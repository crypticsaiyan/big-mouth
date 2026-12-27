import { useQuery } from "convex/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { cueTimes, pickExhibits, templateScript, type Exhibit } from "../../shared/interview";
import type { Speaker } from "../../shared/speaker";
import type { Game } from "../engine/game";

interface Props {
  game: Game;
  /** Who has to explain the defeat, and what it was lost to. */
  speaker: Speaker;
  exhibits: Exhibit[];
  /** undefined while the server is being asked, null when it could not help. */
  id: Id<"interviews"> | null | undefined;
  nextLabel: string;
  onNext(): void;
  /** The speaker sits at the desk now. */
  onReady?(): void;
}

/** How long the reporters stall before the boss starts without a voice track. */
const VOICE_PATIENCE = 9000;

/** The post-fight rant. The 3D character speaks with the real voice track, or mumbles along with the subtitles when there is none. */
export function Interview({ game, speaker, exhibits, id, nextLabel, onNext, onReady }: Props) {
  const data = useQuery(api.interviews.watch, id ? { interviewId: id } : "skip");
  const [patience, setPatience] = useState(true);
  const [line, setLine] = useState("");
  const [state, setState] = useState<"waiting" | "talking" | "done">("waiting");
  const stopRef = useRef<() => void>(() => {});

  const offline = useMemo(
    () => templateScript(pickExhibits(exhibits), speaker),
    // The script belongs to the fight that just ended.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    game.startInterview();
    const t = setTimeout(() => setPatience(false), VOICE_PATIENCE);
    const seated = setTimeout(() => onReady?.(), 700);
    return () => {
      clearTimeout(t);
      clearTimeout(seated);
      stopRef.current();
    };
    // Once per interview, whatever the callbacks look like.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  const lines = data?.lines.length ? data.lines : id === null || !patience ? offline : null;
  const settled = data?.stage === "puppet" || id === null || !patience;
  const ready = lines && (data?.audioUrl || settled) ? lines : null;

  const perform = async (script: string[], audioUrl: string | null) => {
    stopRef.current();
    let stopped = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let silence = () => {};
    stopRef.current = () => {
      stopped = true;
      timers.forEach(clearTimeout);
      silence();
      game.hush();
      game.sound.duck(false);
    };
    let seconds = script.reduce((n, l) => n + 1.1 + l.length * 0.062, 0);
    let analyser: AnalyserNode | null = null;
    const ctx = game.sound.context;
    const out = game.sound.output;
    try {
      if (audioUrl && ctx && out) {
        const buffer = await ctx.decodeAudioData(await (await fetch(audioUrl)).arrayBuffer());
        if (stopped) return;
        const source = ctx.createBufferSource();
        analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.buffer = buffer;
        source.connect(analyser).connect(out);
        source.start();
        seconds = buffer.duration;
        silence = () => source.stop();
      }
    } catch {
      // No sound: subtitles and a mumble still tell the joke.
    }
    if (stopped) return;
    game.sound.duck(true);
    setState("talking");
    for (const cue of cueTimes(script, seconds)) {
      timers.push(
        setTimeout(() => {
          setLine(cue.line);
          game.talk(cue.line, cue.until - cue.at, analyser);
        }, cue.at * 1000),
      );
    }
    timers.push(
      setTimeout(() => {
        game.hush();
        game.sound.duck(false);
        setState("done");
      }, seconds * 1000 + 300),
    );
  };

  const started = useRef(false);
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    void perform(ready, data?.audioUrl ?? null);
  });

  return (
    <div className="press">
      {state === "waiting" && <p className="press-wait">The reporters are shoving each other...</p>}
      {state !== "waiting" && <p className="subtitle" key={line}>{line}</p>}
      <div className="press-bar">
        {state === "done" && ready && (
          <button className="btn" onClick={() => void perform(ready, data?.audioUrl ?? null)}>
            Again
          </button>
        )}
        <button className={`btn ${state === "done" ? "btn-main" : ""}`} onClick={onNext}>
          {state === "done" ? nextLabel : "Skip"}
        </button>
      </div>
    </div>
  );
}
