/** All sound is synthesized here. No samples, so nothing to license and nothing to download. */

type Wave = OscillatorType;

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private crowdGain!: GainNode;
  /** Behind everything: how much of the game may reach an open microphone. */
  private out!: GainNode;
  private ducked = false;
  private close = false;
  private hushed = false;
  private noise!: AudioBuffer;
  private timer = 0;
  private step = 0;
  private nextAt = 0;
  private playing = false;
  /** 0 calm to 1 frantic. */
  intensity = 0.4;
  muted = false;

  /** Must be called from a click or key press. */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext;
    if (!Ctx) return;
    const ctx = (this.ctx = new Ctx());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -16;
    squash.ratio.value = 5;
    this.out = ctx.createGain();
    this.master.connect(squash).connect(this.out).connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.9;
    this.music = ctx.createGain();
    this.music.gain.value = this.band;
    this.sfx.connect(this.master);
    this.music.connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // Crowd bed: filtered noise that swells with excitement.
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 620;
    f.Q.value = 0.6;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.05;
    src.connect(f).connect(this.crowdGain).connect(this.master);
    src.start();
    this.level(0.01);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.03);
  }

  private get band(): number {
    return this.ducked ? (this.close ? 0.04 : 0.09) : 0.34;
  }

  /**
   * Quiet the band while a microphone is open. `close` means the speaker is right beside it, as in a phone. There the
   * whole game gets quieter, because the phone hears its own fight louder than its owner.
   */
  duck(on: boolean, close = false): void {
    this.ducked = on;
    this.close = close;
    this.hushed = false;
    if (this.ctx) this.music.gain.setTargetAtTime(this.band, this.ctx.currentTime, 0.12);
    this.level(0.12);
  }

  /** Somebody is speaking into a phone: nearly silent until they are done. */
  hush(on: boolean): void {
    if (!this.close || on === this.hushed) return;
    this.hushed = on;
    this.level(on ? 0.02 : 0.15);
  }

  private level(time: number): void {
    if (this.ctx) this.out.gain.setTargetAtTime(!this.ducked || !this.close ? 1 : this.hushed ? 0.08 : 0.35, this.ctx.currentTime, time);
  }

  /** Everything holds its breath: band and crowd drop out, then come back. */
  silence(seconds: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const [g, back] of [[this.music, this.band], [this.crowdGain, 0.05]] as const) {
      g.gain.setTargetAtTime(0.004, now, 0.03);
      g.gain.setTargetAtTime(back, now + seconds, 0.05);
    }
  }

  private tone(from: number, to: number, time: number, gain: number, wave: Wave = "square", delay = 0, bus: AudioNode | null = null) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(Math.max(from, 1), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t + time);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    o.connect(g).connect(bus ?? this.sfx);
    o.start(t);
    o.stop(t + time + 0.05);
  }

  private hiss(freq: number, to: number, time: number, gain: number, type: BiquadFilterType = "bandpass", delay = 0, bus: AudioNode | null = null, q = 1) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(to, 20), t + time);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    s.connect(f).connect(g).connect(bus ?? this.sfx);
    s.start(t, Math.random());
    s.stop(t + time + 0.05);
  }

  /** A button in the menus. */
  click(): void {
    this.tone(620, 940, 0.05, 0.1, "triangle");
  }
  letter(i: number): void {
    this.tone(320 + i * 42, 520 + i * 46, 0.09, 0.12, "triangle");
  }
  piece(i: number): void {
    this.tone(700 + i * 90, 300, 0.07, 0.14, "square");
    this.hiss(2600, 900, 0.06, 0.18);
  }
  forged(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.24, 0.13, "square", i * 0.045));
    this.hiss(5200, 1500, 0.35, 0.16, "highpass");
  }
  /** Hands up, let's go. */
  ready(): void {
    this.tone(392, 784, 0.12, 0.13, "square");
    this.hiss(1800, 5200, 0.14, 0.22, "highpass");
  }
  /** Knuckles on a body: a crack on top, a drum below. */
  smack(power = 1): void {
    this.hiss(3600, 700, 0.05, 0.75 * power, "bandpass", 0, null, 0.8);
    this.tone(210, 46, 0.2, 0.85 * power, "sine");
    this.tone(95, 38, 0.26, 0.5 * power, "triangle", 0.01);
  }
  /** 0.6 a pistol, 1 a rifle, 1.6 something that needs a license. */
  shot(power = 1): void {
    this.hiss(5200, 420, 0.07 + 0.07 * power, 0.7 * Math.min(1.2, power), "lowpass");
    this.tone(320 / power, 40, 0.09 + 0.08 * power, 0.6, "square");
    this.hiss(900, 200, 0.2 * power, 0.22, "bandpass", 0.03);
  }
  /** A real explosion: the crack, the body, the rumble that rolls away. */
  blast(power = 1): void {
    const p = Math.min(1.6, power);
    this.hiss(7000, 300, 0.12, 0.9, "lowpass");
    this.tone(150, 22, 0.8 + 0.3 * p, 1, "sine");
    this.hiss(1100, 46, 0.9 + 0.5 * p, 0.95, "lowpass", 0.02);
    this.hiss(300, 60, 1.3 * p, 0.4, "lowpass", 0.2);
  }
  /** Something that burns leaves in a hurry. */
  flame(time = 0.4): void {
    this.hiss(500, 1700, time, 0.55, "bandpass", 0, null, 0.6);
    this.hiss(160, 420, time, 0.5, "lowpass");
  }
  /** A motor in the sky or on the back of a rocket. */
  rocket(time = 0.6): void {
    this.hiss(900, 2600, time, 0.5, "bandpass", 0, null, 0.7);
    this.tone(90, 210, time, 0.22, "sawtooth");
  }
  /** A steel edge through air. */
  blade(): void {
    this.hiss(4200, 9500, 0.12, 0.45, "highpass");
    this.tone(1900, 3300, 0.18, 0.06, "triangle", 0.02);
  }
  /** A throat bigger than the body it is in. */
  roar(time = 1): void {
    this.tone(150, 82, time, 0.34, "sawtooth");
    this.tone(97, 61, time, 0.34, "sawtooth");
    this.hiss(800, 320, time, 0.55, "bandpass", 0, null, 1.6);
  }
  worldFirst(): void {
    [392, 523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, f * 1.005, 0.4, 0.13, "sawtooth", i * 0.07));
  }
  whoosh(power = 1): void {
    this.hiss(420, 2600, 0.22, 0.35 * power, "bandpass", 0, null, 1.4);
  }
  pew(): void {
    this.tone(1100, 180, 0.12, 0.16, "square");
    this.hiss(3000, 700, 0.08, 0.22);
  }
  beam(el: string): void {
    if (el === "water" || el === "wind") this.hiss(1200, 900, 1.0, 0.5, "bandpass", 0, null, 0.7);
    else {
      this.tone(el === "sound" ? 330 : 140, el === "sound" ? 300 : 95, 1.0, 0.18, "sawtooth");
      this.tone(el === "sound" ? 415 : 283, el === "sound" ? 380 : 190, 1.0, 0.12, "sawtooth");
      this.hiss(900, 1600, 1.0, 0.18);
    }
  }
  /** One impact voice per material family, scaled by how hard it landed. */
  hit(mat: string, power: number): void {
    const p = Math.min(1.5, power);
    this.tone(170, 38, 0.24 + p * 0.12, 0.62 * p, "sine");
    this.hiss(900, 160, 0.16, 0.5 * p, "lowpass");
    if (mat === "metal" || mat === "gold") for (const f of [812, 1217, 1903]) this.tone(f, f * 0.99, 0.5, 0.075 * p, "square");
    else if (mat === "glass" || mat === "ice") for (let i = 0; i < 5; i++) this.tone(2100 + Math.random() * 2600, 1500, 0.16, 0.07, "triangle", i * 0.022);
    else if (mat === "food" || mat === "flesh" || mat === "slime") {
      this.hiss(700, 220, 0.2, 0.55 * p, "bandpass", 0, null, 3);
      this.tone(260, 90, 0.16, 0.3 * p, "triangle");
    } else if (mat === "plastic") this.tone(900, 1500, 0.13, 0.17, "sine", 0.03);
    else if (mat === "wood" || mat === "paper") this.tone(420, 190, 0.09, 0.3 * p, "triangle");
  }
  /** Voices for powers. Low and slow opens a world, high and fast cuts it. */
  power(kind: "dark" | "domain" | "freeze" | "aura" | "chains" | "charge" | "slash" | "rift" | "vortex" | "lightning" | "pillar" | "wave" | "spikes" | "clones" | "crack" | "shatter"): void {
    switch (kind) {
      case "dark": this.tone(110, 42, 0.8, 0.4, "sawtooth"); this.hiss(900, 90, 0.7, 0.3, "lowpass"); break;
      case "domain": this.tone(48, 82, 1.1, 0.7, "sine"); [196, 233, 294].forEach((f) => this.tone(f, f * 0.98, 1.2, 0.1, "sawtooth")); this.hiss(120, 3200, 0.7, 0.4); break;
      case "freeze": [1568, 1175, 784, 392].forEach((f, i) => this.tone(f, f * 0.6, 0.3, 0.16, "triangle", i * 0.06)); this.tone(900, 40, 0.5, 0.3, "sine"); break;
      case "aura": this.hiss(300, 1800, 0.6, 0.4); this.tone(90, 260, 0.6, 0.24, "sawtooth"); break;
      case "charge": this.tone(140, 900, 0.62, 0.2, "sawtooth"); this.tone(280, 1800, 0.62, 0.1, "triangle"); break;
      case "slash": this.hiss(7000, 1400, 0.16, 0.6, "highpass"); this.tone(2600, 500, 0.12, 0.18, "sawtooth"); break;
      case "rift": this.hiss(200, 5200, 0.35, 0.7, "bandpass", 0, null, 3); this.tone(70, 38, 0.9, 0.6, "sawtooth"); break;
      case "vortex": this.tone(60, 180, 1.2, 0.5, "sawtooth"); this.hiss(250, 1500, 1.2, 0.5, "bandpass", 0, null, 4); break;
      case "lightning": this.hiss(6000, 180, 0.4, 0.8, "lowpass"); this.tone(1800, 60, 0.14, 0.3, "square"); break;
      case "pillar": this.hiss(500, 2400, 0.9, 0.5); this.tone(98, 196, 0.9, 0.3, "sawtooth"); break;
      case "wave": this.hiss(260, 1300, 1.1, 0.9, "lowpass"); this.tone(55, 40, 1, 0.5, "sine"); break;
      case "spikes": [0, 0.05, 0.1, 0.15].forEach((d, i) => { this.tone(900 + i * 260, 300, 0.12, 0.18, "square", d); this.hiss(4200, 900, 0.1, 0.3, "bandpass", d); }); break;
      case "clones": [660, 660, 660].forEach((f, i) => this.tone(f, f * 1.7, 0.09, 0.18, "square", i * 0.07)); break;
      case "chains": for (let i = 0; i < 6; i++) this.tone(1900 + (i % 3) * 400, 1200, 0.07, 0.14, "square", i * 0.04); break;
      case "crack": [0, 0.07, 0.12, 0.2].forEach((d) => this.hiss(5200, 1800, 0.05, 0.5, "highpass", d)); break;
      case "shatter": this.boom(); for (let i = 0; i < 9; i++) this.tone(2200 + ((i * 733) % 2600), 1500, 0.3, 0.08, "triangle", i * 0.03); this.hiss(8000, 2400, 0.6, 0.6, "highpass"); break;
    }
  }
  tink(): void {
    this.tone(2400, 2300, 0.35, 0.16, "triangle");
    this.tone(3650, 3600, 0.22, 0.08, "sine");
  }
  boom(): void {
    this.tone(120, 24, 0.9, 0.95, "sine");
    this.hiss(1400, 60, 0.85, 0.9, "lowpass");
  }
  buzz(): void {
    this.tone(150, 140, 0.42, 0.24, "sawtooth");
    this.tone(143, 134, 0.42, 0.24, "sawtooth");
  }
  hurt(): void {
    this.tone(420, 110, 0.22, 0.36, "square");
  }
  jump(): void {
    this.tone(260, 640, 0.14, 0.16, "square");
  }
  warn(): void {
    this.tone(880, 880, 0.07, 0.12, "square");
    this.tone(880, 880, 0.07, 0.12, "square", 0.11);
  }
  /** A foot on wet asphalt: 0.25 for a person, 1 and more for a giant. */
  footstep(weight: number): void {
    const loud = Math.min(1, weight);
    if (weight > 0.5) this.tone(74, 34, 0.16, 0.3 * loud, "sine");
    this.hiss(weight > 0.5 ? 420 : 1500, weight > 0.5 ? 110 : 500, weight > 0.5 ? 0.12 : 0.05, 0.05 + 0.13 * loud, "lowpass");
  }
  land(): void {
    this.tone(110, 40, 0.18, 0.55, "sine");
    this.hiss(500, 120, 0.18, 0.4, "lowpass");
  }
  heal(): void {
    [523, 784, 1047].forEach((f, i) => this.tone(f, f, 0.3, 0.1, "sine", i * 0.07));
  }
  bell(): void {
    for (const [f, g] of [[620, 0.3], [1240, 0.16], [1873, 0.1]] as const) this.tone(f, f * 0.995, 1.5, g, "sine");
  }
  gasp(): void {
    this.hiss(900, 1900, 0.4, 0.28, "bandpass", 0, null, 0.8);
  }
  cheer(power = 1): void {
    const c = this.ctx;
    if (!c) return;
    const g = this.crowdGain.gain;
    g.cancelScheduledValues(c.currentTime);
    g.setTargetAtTime(0.12 + 0.26 * power, c.currentTime, 0.05);
    g.setTargetAtTime(0.05, c.currentTime + 0.5 + power, 0.7);
  }

  /** Gibberish voice for the boss when there is no real speech: one blip per syllable. */
  mumble(pitch: number): void {
    const f = pitch * (0.85 + Math.random() * 0.4);
    this.tone(f, f * 0.8, 0.09, 0.2, "sawtooth");
    this.hiss(f * 6, f * 4, 0.05, 0.1);
  }

  startMusic(): void {
    if (!this.ctx || this.playing) return;
    this.playing = true;
    this.step = 0;
    this.nextAt = this.ctx.currentTime + 0.08;
    this.timer = window.setInterval(() => this.schedule(), 40);
  }

  stopMusic(): void {
    this.playing = false;
    window.clearInterval(this.timer);
  }

  /** A swaggering big-band brawl: drums, walking tuba, off-beat stabs, brass when it heats up. */
  private schedule() {
    const c = this.ctx;
    if (!c) return;
    const beat = 60 / (118 + this.intensity * 26) / 4;
    while (this.nextAt < c.currentTime + 0.14) {
      const s = this.step % 64;
      const d = Math.max(0, this.nextAt - c.currentTime) + (s % 2 ? beat * 0.22 : 0);
      const bar = Math.floor(s / 16);
      const root = [55, 55, 65.4, 49][bar]!;
      const hot = this.intensity > 0.55;
      if (s % 8 === 0 || (hot && s % 16 === 11)) this.tone(150, 42, 0.17, 0.85, "sine", d, this.music);
      if (s % 8 === 4) {
        this.hiss(1900, 900, 0.13, 0.6, "bandpass", d, this.music);
        this.tone(230, 140, 0.09, 0.3, "triangle", d, this.music);
      }
      if (s % 2 === 0) this.hiss(8000, 7000, 0.035, s % 4 === 2 ? 0.26 : 0.13, "highpass", d, this.music);
      const walk = [1, 0, 1, 0, 1.5, 0, 1.335, 0, 1, 0, 1.189, 0, 1.335, 0, 1.414, 0][s % 16]!;
      if (walk) this.tone(root * walk * 2, root * walk * 1.98, 0.15, 0.5, "sawtooth", d, this.music);
      if (s % 8 === 6 || s % 16 === 3) for (const k of [2.378, 3, 3.564]) this.tone(root * k * 2, root * k * 2, 0.08, 0.14, "square", d, this.music);
      if (hot) {
        const lick = [0, 0, 4, 0, 4.757, 0, 5.339, 5.656, 0, 5.339, 0, 4.757, 0, 4, 0, 0][s % 16]!;
        if (lick && bar % 2 === 1) for (const x of [1, 1.004]) this.tone(root * lick * 2 * x, root * lick * 2 * x, 0.14, 0.17, "sawtooth", d, this.music);
      }
      this.step++;
      this.nextAt += beat;
    }
  }
}
