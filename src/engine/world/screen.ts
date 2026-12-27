import { CanvasTexture, CylinderGeometry, Group, MathUtils, Mesh, ShaderMaterial, SRGBColorSpace, Texture, VideoTexture } from "three";
import { look } from "../looks/look";
import { grin, NOISE } from "./print";
import type { Screen } from "./world";

const W = 1024;
const H = 576;

export type ScreenCard =
  | { kind: "idle" }
  | { kind: "blank" }
  | { kind: "boss"; name: string; title: string }
  | { kind: "word"; word: string; note: string; tone?: string }
  | { kind: "verdict"; top: string; big: string; tone: string }
  | { kind: "ko"; word: string }
  | { kind: "talk"; name: string; exhibit?: string };

/** Middle of the picture, in world coordinates, for cameras that want to look at it. */
export const SCREEN = { y: 15.6, z: -33.4, wide: 27, tall: 15.2 };
/** Curved like the front of a round house. */
export const BEND = 40;

/** The giant video wall over the ring. It shouts along during a fight, and afterwards the fallen boss speaks on it. */
export class EchoScreen implements Screen {
  readonly root = new Group();
  readonly spot = SCREEN;
  private canvas = document.createElement("canvas");
  private g = this.canvas.getContext("2d", { willReadFrequently: true })!;
  private words: CanvasTexture;
  private material: ShaderMaterial;
  /** On a phone the announcements sit right over this, so it stays without text behind them. */
  plain = false;
  private video: VideoTexture | null = null;
  private text = 0;
  private hold = 0;
  private pulse = 0;

  constructor() {
    this.canvas.width = W;
    this.canvas.height = H;
    this.words = new CanvasTexture(this.canvas);
    this.words.colorSpace = SRGBColorSpace;
    this.words.anisotropy = 4;
    this.material = new ShaderMaterial({
      uniforms: { map: { value: this.words as Texture }, uGrin: { value: grin(512) }, uVideo: { value: 0 }, uTime: { value: 0 }, uText: { value: 0 }, uPulse: { value: 0 }, uTone: { value: [1, 0.25, 0.2] } },
      vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D map; uniform sampler2D uGrin; uniform float uVideo; uniform float uTime; uniform float uText; uniform float uPulse; uniform vec3 uTone; ${NOISE}
        void main(){
          vec2 p = (vUv - .5) * vec2(1.777, 1.); float a = atan(p.y, p.x), r = length(p); vec3 c;
          // The show's own picture: hard rays that turn, in three inks.
          float step12 = floor(uTime * 12.) / 12.; float ray = floor(a * 7. / 3.14159 + step12 * .35); float jag = gh(vec2(ray, 3.)) * .16;
          vec3 inkA = vec3(.95,.13,.10), inkB = vec3(1.,.42,.16), inkC = vec3(.05,.62,.78), inkD = vec3(.16,.05,.36);
          c = mod(ray, 2.) < 1. ? inkA : inkB; c = r < .34 + jag + uPulse * .1 ? (mod(ray, 2.) < 1. ? inkD : inkD * 1.7) : c; c = r > .74 + jag ? inkC : c;
          float ring = fract(r * 2.2 - uTime * .35); c = mix(c, c * 1.5, step(.93, ring));
          vec2 gu = vec2(p.x / (.78 + uPulse * .1) + .5, p.y / (.39 + uPulse * .05 + .02 * sin(uTime * 3.)) + .5);
          vec2 inside = step(abs(gu - .5), vec2(.499)); vec4 m = texture2D(uGrin, gu) * inside.x * inside.y;
          vec3 idle = mix(c, m.rgb, m.a * (1. - uText));
          vec4 t = texture2D(map, vUv); vec3 say = mix(mix(idle * vec3(.35,.3,.45), uTone * .5, .35), t.rgb, t.a);
          c = mix(idle, say, uText); c = mix(c, texture2D(map, vUv).rgb, uVideo);
          // Lamps: visible as dots only from close by.
          vec2 dots = vUv * vec2(320., 180.); float fine = smoothstep(.9, .35, max(fwidth(dots.x), fwidth(dots.y))); vec2 f = abs(fract(dots) - .5);
          c *= mix(1., .72 + .5 * smoothstep(.46, .3, max(f.x, f.y)), fine); c *= .97 + .05 * step(.5, fract(vUv.y * 45. - uTime * .7)) * (1. - uVideo);
          gl_FragColor = vec4(c * mix(1.25, 1.02, uVideo), 1.);
        }`,
    });
    const { y, z, wide, tall } = SCREEN;
    const arc = wide / BEND;
    // Curved like the front of the house, seen from outside.
    const pane = new Mesh(new CylinderGeometry(BEND, BEND, tall, 40, 1, true, -arc / 2, arc), this.material);
    pane.position.set(0, y, z - BEND);
    this.root.add(pane);
  }

  /** Shows a card for a few seconds, then goes back to its own picture. */
  show(card: ScreenCard): void {
    if (this.video) this.play(null);
    this.pulse = 1;
    if (card.kind === "idle" || card.kind === "blank") {
      this.hold = 0;
      return;
    }
    const { g } = this;
    g.clearRect(0, 0, W, H);
    g.textAlign = "center";
    g.textBaseline = "middle";
    const line = (text: string, y: number, max: number, color: string, wide = 900) => {
      let size = max;
      do g.font = `800 ${(size -= 4)}px '${look.letters.family}'`;
      while (g.measureText(text).width > wide && size > 24);
      g.save();
      g.translate(W / 2, y);
      g.transform(1, 0, look.letters.slant, 1, 0, 0);
      g.lineJoin = "round";
      g.lineWidth = Math.max(10, size * 0.2);
      g.strokeStyle = look.letters.line;
      g.strokeText(text, 0, 0);
      g.fillStyle = color;
      g.fillText(text, 0, 0);
      g.restore();
    };
    const [small, big, note, tone] =
      card.kind === "boss" ? [card.title, card.name, "", "#e0342f"]
      : card.kind === "word" ? ["", card.word, card.note, card.tone ?? "#ffd23f"]
      : card.kind === "verdict" ? [card.top, card.big, "", card.tone]
      : card.kind === "ko" ? ["Knocked out by", card.word, "", "#ffd23f"]
      : [card.exhibit ? "Knocked out by" : "Live from the ring", card.exhibit ?? card.name, "", "#35d6e8"];
    if (small) line(small, 128, 62, "#ffffff");
    line(big, small ? 316 : note ? 256 : 288, card.kind === "verdict" ? 300 : 220, "#fff6e0");
    if (note) line(note, 440, 58, tone);
    this.words.needsUpdate = true;
    this.hold = card.kind === "talk" ? 1e9 : card.kind === "ko" ? 8 : 2.6;
  }

  /** Put a talking-boss video on the wall. */
  play(element: HTMLVideoElement | null): void {
    this.video?.dispose();
    this.video = element ? new VideoTexture(element) : null;
    if (this.video) this.video.colorSpace = SRGBColorSpace;
    this.material.uniforms.map!.value = this.video ?? this.words;
    this.material.uniforms.uVideo!.value = this.video ? 1 : 0;
  }

  update(dt: number, t: number): void {
    const u = this.material.uniforms;
    this.hold -= dt;
    this.pulse *= Math.exp(-dt * 5);
    this.text = MathUtils.damp(this.text, this.hold > 0 && !this.plain ? 1 : 0, 16, dt);
    u.uTime!.value = t;
    u.uText!.value = this.text;
    u.uPulse!.value = this.pulse;
  }
}
