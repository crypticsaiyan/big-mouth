import { api } from "../../convex/_generated/api";
import { convex, me } from "../net/backend";
import { noteFailure } from "../net/watchdog";
import { savedEar } from "./devices";

/** "ready" hears the room but sends nothing yet. */
export type MicState = "off" | "starting" | "ready" | "on" | "unavailable";

export interface MicEvents {
  onState(state: MicState, why?: string): void;
  /** The words so far, while you are still talking. */
  onPartial(text: string): void;
  /** A finished shout, with the time from your last sound to the words being ready. */
  onShout(text: string, heardMs: number): void;
  onLevel(level: number): void;
}

const RATE = 16000;

/**
 * Runs on the audio thread: averages the sound down to 16 kHz, which is all speech needs and a third of the upload,
 * then hands over about 60 ms at a time with how loud it was.
 */
const WORKLET = `registerProcessor("ears", class extends AudioWorkletProcessor {
  constructor() { super(); this.size = ${RATE * 0.06}; this.buffer = new Int16Array(this.size); this.n = 0; this.peak = 0; this.sum = 0; this.count = 0; this.phase = 0; }
  process(inputs) {
    const input = inputs[0][0];
    if (!input) return true;
    for (const s of input) {
      this.peak = Math.max(this.peak, Math.abs(s));
      this.sum += s; this.count++; this.phase += ${RATE};
      if (this.phase < sampleRate) continue;
      this.phase -= sampleRate;
      this.buffer[this.n++] = Math.max(-1, Math.min(1, this.sum / this.count)) * 32767;
      this.sum = this.count = 0;
      if (this.n === this.size) {
        this.port.postMessage({ pcm: this.buffer.buffer, peak: this.peak }, [this.buffer.buffer]);
        this.buffer = new Int16Array(this.size); this.n = 0; this.peak = 0;
      }
    }
    return true;
  }
});`;

/** One second of sound waiting to go out. Past this the connection is too slow, and old sound is worth less than new. */
const BACKLOG = RATE * 2;

/** How often a line that dropped is opened again before we give up. Being understood once starts the count anew. */
const TRIES = 3;

export const LOUD = 0.045;
/** The service counts every second of an open line, so after this long without a word it is closed. The next sound, even a quiet one, opens it again and nothing of it is lost. */
const DOZE_MS = 60_000, STIR = LOUD / 2;
/** Pieces of sound kept from before somebody spoke, so the start of the first word is not lost, and the most that may wait. */
const BEFORE = 8, KEPT = 60;

/**
 * Live speech through AssemblyAI. The server mints a one-minute token, then the browser streams straight to
 * AssemblyAI, so audio never passes through our backend.
 */
export class Mic {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private socket: WebSocket | null = null;
  private lastLoud = 0;
  /** Increases on every start and stop, so answers that arrive after a stop are ignored. */
  private turn = 0;
  /** Sound that waits for the line to open, and how many loud pieces came in a row. */
  private kept: ArrayBuffer[] = [];
  private loud = 0;
  private calling = false;
  private tries = 0;
  /** When anybody was heard last, and whether the line was closed because of that. */
  private voiceAt = 0;
  private dozing = false;

  constructor(private events: MicEvents) {}

  /**
   * `terms` are words worth listening for, such as the ideas the house is yelling. A `patient` microphone calls the
   * service only once somebody speaks, because the service counts every second of an open line.
   */
  async start(terms: string[], patient = false): Promise<void> {
    this.stop();
    const turn = ++this.turn;
    this.tries = 0;
    this.events.onState("starting");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser has no microphone access. Typing works.");
      const [stream, token] = await Promise.all([
        // A token can fail or hang while the browser has already opened the microphone.
        this.open(savedEar()).then((opened) => {
          if (turn !== this.turn) opened.getTracks().forEach((t) => t.stop());
          else {
            this.stream = opened;
            for (const track of opened.getAudioTracks()) track.addEventListener("ended", () => turn === this.turn && this.fail("The microphone is gone. Typing works."));
          }
          return opened;
        }),
        patient ? null : convex.action(api.voice.token, { me }),
      ]);
      if (turn !== this.turn) return;
      // The smallest sound buffers tear when a phone is busy drawing, and a torn word is a wrong word.
      const context = (this.context = new AudioContext({ latencyHint: "balanced" }));
      // Without a click on this page yet, the browser keeps the sound asleep until the first one.
      if (context.state === "suspended") for (const e of ["pointerdown", "keydown"]) window.addEventListener(e, () => context.state === "suspended" && void context.resume(), { once: true });
      const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
      await context.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      if (turn !== this.turn) return;

      const ears = new AudioWorkletNode(context, "ears", { numberOfOutputs: 0 });
      ears.port.onmessage = ({ data }: MessageEvent<{ pcm: ArrayBuffer; peak: number }>) => {
        if (turn !== this.turn) return;
        this.loud = data.peak > (this.dozing ? STIR : LOUD) ? this.loud + 1 : 0;
        if (this.loud) this.lastLoud = this.voiceAt = performance.now();
        else if (!patient && this.socket?.readyState === WebSocket.OPEN && performance.now() - this.voiceAt > DOZE_MS) this.doze();
        this.events.onLevel(Math.min(1, data.peak * 3));
        if (patient || this.dozing) this.wait(data.pcm, terms);
        else this.send(data.pcm);
      };
      context.createMediaStreamSource(stream).connect(ears);
      if (token) this.connect(token, terms, turn, patient);
      else this.events.onState("ready");
    } catch (error) {
      if (turn === this.turn) this.refuse(error);
    }
  }

  /** The microphone the player picked. When it is not plugged in today, the one the computer prefers. */
  private open(ear: string): Promise<MediaStream> {
    const how = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
    const any = () => navigator.mediaDevices.getUserMedia({ audio: how });
    if (!ear) return any();
    const turn = this.turn;
    return navigator.mediaDevices.getUserMedia({ audio: { ...how, deviceId: { exact: ear } } }).catch((error: unknown) => {
      if (turn !== this.turn || (error instanceof DOMException && error.name === "NotAllowedError")) throw error;
      return any();
    });
  }

  /** Two loud pieces in a row are a voice and not the click of a button. */
  private wait(pcm: ArrayBuffer, terms: string[]): void {
    this.kept.push(pcm);
    if (this.socket?.readyState === WebSocket.OPEN) {
      // At most twice as fast as it was spoken, or the service hangs up.
      for (const piece of this.kept.splice(0, 2)) this.send(piece);
      return;
    }
    if (!this.calling && this.loud >= 2) {
      this.calling = true;
      const { turn } = this;
      convex.action(api.voice.token, { me }).then((token) => turn === this.turn && this.calling && this.connect(token, terms, turn, true), (error: unknown) => turn === this.turn && this.refuse(error));
    }
    const most = this.calling ? KEPT : BEFORE;
    if (this.kept.length > most) this.kept.splice(0, this.kept.length - most);
  }

  /** Closes the line but keeps the ears open. The next voice opens it again, except after the `last` time. */
  hangUp(last = false): void {
    const { socket } = this;
    this.socket = null;
    this.calling = last;
    this.kept = [];
    this.loud = 0;
    this.end(socket);
    if (this.stream) this.events.onState("ready");
  }

  private doze(): void {
    const { socket } = this;
    this.dozing = true;
    this.socket = null;
    this.calling = false;
    this.kept = [];
    this.end(socket);
  }

  private send(pcm: ArrayBuffer): void {
    const { socket } = this;
    if (socket?.readyState === WebSocket.OPEN && socket.bufferedAmount < BACKLOG) socket.send(pcm);
  }

  /** One lost connection, or the end of a long session, must not silence anybody for the rest of a match. */
  private redial(terms: string[], turn: number, patient: boolean): void {
    this.events.onPartial("");
    if (++this.tries > TRIES) return this.fail("The microphone line dropped. Typing works.");
    if (this.dozing) return this.doze();
    if (patient) return this.hangUp();
    this.socket = null;
    this.events.onState("starting");
    setTimeout(() => {
      if (turn !== this.turn) return;
      convex.action(api.voice.token, { me }).then((token) => turn === this.turn && this.connect(token, terms, turn, false), (error: unknown) => turn === this.turn && this.refuse(error));
    }, 400 * this.tries);
  }

  private connect(token: string, terms: string[], turn: number, patient: boolean): void {
    this.end(this.socket);
    const query = new URLSearchParams({
      token,
      sample_rate: String(RATE),
      encoding: "pcm_s16le",
      speech_model: "assemblyai-stt-3-7-realtime-agent",
      mode: "min_latency",
      language_codes: '["en"]',
      keyterms_prompt: JSON.stringify(terms.slice(0, 100)),
    });
    const socket = (this.socket = new WebSocket(`wss://streaming.assemblyai.com/v3/ws?${query}`));
    socket.binaryType = "arraybuffer";
    const mine = () => turn === this.turn && socket === this.socket;
    socket.onmessage = (e) => mine() && this.hear(JSON.parse(e.data as string) as Heard);
    // A local stop has already retired this socket. Even a clean remote close needs a new line.
    socket.onerror = socket.onclose = () => mine() && this.redial(terms, turn, patient);
  }

  private refuse(error: unknown): void {
    const why = error instanceof DOMException ? error.name : "", denied = why === "NotAllowedError", missing = why === "NotFoundError";
    if (!denied && !missing) noteFailure("voice", error);
    const known = (error as { data?: unknown }).data;
    this.fail(denied ? "Microphone blocked. Allow it in the address bar, or just type." : missing ? "No microphone found. Typing works." : typeof known === "string" ? known : "No microphone right now. Typing works.");
  }

  private end(socket: WebSocket | null): void {
    if (socket?.readyState === WebSocket.OPEN) socket.send('{"type":"Terminate"}');
    socket?.close();
  }

  stop(): void {
    this.turn++;
    this.dozing = false;
    this.end(this.socket);
    this.calling = false;
    this.kept = [];
    this.loud = 0;
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.context?.close();
    this.socket = this.stream = this.context = null;
    this.events.onLevel(0);
    this.events.onPartial("");
    this.events.onState("off");
  }

  private hear(message: Heard): void {
    if (message.type === "Begin") {
      this.voiceAt = performance.now();
      this.events.onState("on");
    }
    if (message.type !== "Turn") return;
    this.tries = 0;
    // Somebody whispers. That is not loud, but it is a word.
    if (message.transcript) this.voiceAt = performance.now();
    const text = message.transcript.trim();
    if (!message.end_of_turn) {
      this.events.onPartial(text);
      return;
    }
    this.events.onPartial("");
    if (text) this.events.onShout(text, Math.max(0, Math.round(performance.now() - this.lastLoud)));
  }

  private fail(why: string): void {
    this.stop();
    if (why) this.events.onState("unavailable", why);
  }
}

type Heard = { type: "Begin" } | { type: "Termination" } | { type: "SpeechStarted" } | { type: "Turn"; transcript: string; end_of_turn: boolean };
