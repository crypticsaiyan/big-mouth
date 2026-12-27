import { CanvasTexture, Group, MathUtils, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Texture, VideoTexture } from "three";
import type { ScreenCard } from "../../world/screen";
import type { Screen } from "../../world/world";

const W = 1024;
const H = 576;

/** A sheet of glowing vapor in front of the gate. Words burn in it, and after a fight the fallen boss speaks through it. */
export class VaporScreen implements Screen {
  readonly root = new Group();
  readonly spot = { y: 7.4, z: -15.6 };
  private canvas = document.createElement("canvas");
  private g = this.canvas.getContext("2d", { willReadFrequently: true })!;
  private words: CanvasTexture;
  private material: ShaderMaterial;
  private mesh: Mesh;
  /** On a phone the announcements sit right over this, so it stays empty behind them. */
  plain = false;
  private want = 0;
  private video: VideoTexture | null = null;

  constructor() {
    this.canvas.width = W;
    this.canvas.height = H;
    this.words = new CanvasTexture(this.canvas);
    this.words.colorSpace = SRGBColorSpace;
    this.words.anisotropy = 4;
    this.material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { map: { value: this.words as Texture }, uVideo: { value: 0 }, uTime: { value: 0 }, uShow: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D map; uniform float uVideo; uniform float uTime; uniform float uShow;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          vec2 q = vUv; float a = n(vec2(q.x*5., q.y*4.-uTime*.35))*.6 + n(vec2(q.x*11.+4., q.y*9.-uTime*.6))*.4;
          vec2 e = abs(vUv-.5)*2.; float edge = 1.-smoothstep(.55,1.,max(pow(e.x,2.2),pow(e.y,2.))+ (a-.5)*.5);
          vec2 warp = vec2(a-.5, n(q*8.+uTime*.3)-.5) * (.012*(1.-uVideo) + .3*pow(1.-uShow, 2.));
          vec3 c = texture2D(map, clamp(vUv+warp, 0.,1.)).rgb;
          vec3 vapor = mix(vec3(.05,.045,.04), vec3(.5,.32,.12), pow(a, 3.)*.5);
          vec3 col = uVideo > .5 ? c*1.15 + vapor*.12 : vapor*.5 + c*vec3(2.6,1.9,1.05);
          float alpha = uVideo > .5 ? edge : max(dot(c, vec3(.4))*2.4, .5*a) * edge;
          gl_FragColor = vec4(col, clamp(alpha,0.,1.)*uShow);
        }`,
    });
    this.mesh = new Mesh(new PlaneGeometry(18.4, 10.35), this.material);
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
    this.root.position.set(0, this.spot.y, this.spot.z);
    this.root.add(this.mesh);
  }

  /** During a fight the interface speaks. Only the interview uses the vapor, so the sky stays open. */
  show(card: ScreenCard): void {
    if (this.video) this.play(null);
    this.want = card.kind === "talk" ? 1 : 0;
    if (card.kind !== "talk") return;
    const { g } = this;
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#d9b877";
    g.font = "600 34px 'Cormorant Garamond'";
    g.letterSpacing = "10px";
    g.fillText((card.exhibit ? "Slain by" : "The fallen speaks").toUpperCase(), W / 2, 92);
    const text = card.exhibit ?? card.name;
    let size = 132;
    g.letterSpacing = "4px";
    do g.font = `600 ${(size -= 4)}px 'Cormorant Garamond'`;
    while (g.measureText(text).width > 860 && size > 30);
    g.fillStyle = "#f7e6c0";
    g.fillText(text, W / 2, 190);
    g.strokeStyle = "#d9b877";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(W / 2 - 230, 270);
    g.lineTo(W / 2 + 230, 270);
    g.stroke();
    this.words.needsUpdate = true;
  }

  /** Put a talking-boss video in the vapor. */
  play(element: HTMLVideoElement | null): void {
    this.video?.dispose();
    this.video = element ? new VideoTexture(element) : null;
    if (this.video) {
      this.video.colorSpace = SRGBColorSpace;
      this.want = 1;
    }
    this.material.uniforms.map!.value = this.video ?? this.words;
    this.material.uniforms.uVideo!.value = this.video ? 1 : 0;
  }

  update(dt: number, t: number): void {
    const u = this.material.uniforms;
    u.uTime!.value = t;
    u.uShow!.value = MathUtils.damp(u.uShow!.value as number, this.plain && !this.video ? 0 : this.want, 3, dt);
    this.mesh.visible = (u.uShow!.value as number) > 0.01;
  }
}
