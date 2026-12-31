import { Color, HalfFloatType, NearestFilter, NoBlending, NoToneMapping, PCFShadowMap, PerspectiveCamera, RGFormat, SRGBColorSpace, Scene, ShaderMaterial, Uniform, Vector2, Vector3, WebGLRenderTarget, WebGLRenderer, type Object3D, type Texture } from "three";
import { BlendFunction, BloomEffect, CopyPass, Effect, EffectAttribute, EffectComposer, EffectPass, RenderPass, ShaderPass, SMAAEffect, SMAAPreset } from "postprocessing";
import { view } from "../fx/sheets";
import { look } from "../looks/look";
import { NO_REFLECTION } from "../world/mirror";
import { Cinema } from "./cinema";
import { grain } from "./detail";
import { LEVELS, Pace, type Picture } from "./pace";

/** One broken pixel (not a number, or infinitely bright) would spread through the bloom and turn the whole screen black. */
const SOUND_PIXEL = /* glsl */ `
vec3 sound(vec3 c){ return any(isnan(c)) || any(isinf(c)) ? vec3(0.) : clamp(c, 0., 60.); }
`;

/**
 * The ink. Stored depth is flat over any flat surface, whatever its angle, so where it bends or jumps there is an edge.
 * That finds outlines and creases of everything on screen, also of weapons nobody has ever seen.
 */
class InkEffect extends Effect {
  constructor() {
    super(
      "InkEffect",
      /* glsl */ `
      uniform float uWidth;
      float bend(vec2 uv, vec2 o, float d){ return abs(readDepth(uv + o) + readDepth(uv - o) - 2. * d); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
        vec2 px = uWidth / resolution; float z = -getViewZ(depth);
        float e = max(max(bend(uv, vec2(px.x, 0.), depth), bend(uv, vec2(0., px.y), depth)), .8 * max(bend(uv, px * .75, depth), bend(uv, vec2(px.x, -px.y) * .75, depth)));
        // Turns the jump in stored depth into a jump in meters, relative to the distance.
        float jump = e * z * (cameraFar - cameraNear) / (cameraFar * cameraNear);
        float ink = smoothstep(.012, .03, jump) * (1. - smoothstep(26., 60., z)) * step(depth, .99999);
        outputColor = vec4(mix(inputColor.rgb, vec3(.018, .010, .045), ink * .92), inputColor.a);
      }`,
      { attributes: EffectAttribute.DEPTH, blendFunction: BlendFunction.NORMAL, uniforms: new Map<string, Uniform>([["uWidth", new Uniform(1.3)]]) },
    );
  }
}

/**
 * Soft darkness where things touch: feet on the floor, an arm on a chest. Read from depth alone. It is soft anyway, so it
 * is worked out on a picture of half the size, and laid over the full one without crossing an edge.
 */
class ContactEffect extends Effect {
  private half = new WebGLRenderTarget(4, 4, { type: HalfFloatType, format: RGFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });
  private work: ShaderPass;
  private sketch: ShaderMaterial;

  constructor(strength: number) {
    super(
      "ContactEffect",
      /* glsl */ `
      uniform sampler2D uHalf; uniform vec2 uHalfSize; uniform float uOn;
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
        outputColor = inputColor; float far = -getViewZ(depth); if (far > 70. || uOn == 0.) return;
        vec2 at = uv * uHalfSize - .5, low = floor(at), f = at - low; float sum = 0., all = 0.;
        for (int i = 0; i < 4; i++) {
          vec2 o = vec2(i & 1, i >> 1); vec2 s = texelFetch(uHalf, clamp(ivec2(low + o), ivec2(0), ivec2(uHalfSize) - 1), 0).rg;
          vec2 near = mix(1. - f, f, o); float w = (near.x * near.y + .04) / (.004 + abs(s.g - far) / far);
          sum += s.r * w; all += w;
        }
        outputColor.rgb = inputColor.rgb * mix(vec3(1.), vec3(.30,.28,.52), sum / all);
      }`,
      { attributes: EffectAttribute.DEPTH, blendFunction: BlendFunction.NORMAL, uniforms: new Map<string, Uniform>([["uHalf", new Uniform(null)], ["uHalfSize", new Uniform(new Vector2(1, 1))], ["uOn", new Uniform(1)]]) },
    );
    this.uniforms.get("uHalf")!.value = this.half.texture;
    this.sketch = new ShaderMaterial({
      depthTest: false, depthWrite: false, blending: NoBlending,
      uniforms: { uDepth: { value: null }, uStrength: { value: strength }, uSpan: { value: new Vector2(1, 1) }, uTaps: { value: 12 }, uLens: { value: new Vector2(0.1, 100) }, uSize: { value: new Vector2(1, 1) } },
      vertexShader: "void main(){ gl_Position = vec4(position.xy, 1., 1.); }",
      fragmentShader: /* glsl */ `
      uniform highp sampler2D uDepth; uniform float uStrength; uniform vec2 uSpan; uniform int uTaps; uniform vec2 uLens; uniform vec2 uSize;
      vec3 place(vec2 uv){ float z = -uLens.x * uLens.y / (uLens.y - textureLod(uDepth, uv, 0.).r * (uLens.y - uLens.x)); return vec3((uv * 2. - 1.) * uSpan * -z, z); }
      void main(){
        vec2 px = 2. / uSize, uv = (floor(gl_FragCoord.xy) * 2. + .5) / uSize; vec3 p = place(uv); float far = -p.z; gl_FragColor = vec4(0., far, 0., 1.); if (far > 70.) return;
        vec3 r = place(uv + vec2(px.x, 0.)) - p, l = p - place(uv - vec2(px.x, 0.)), t = place(uv + vec2(0., px.y)) - p, b = p - place(uv - vec2(0., px.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
        float reach = .55 + far * .012; vec2 size = reach / (uSpan * far) * .5; float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.28318; float sum = 0.;
        for (int i = 0; i < uTaps; i++) {
          float k = (float(i) + .5) / float(uTaps); float a = turn + float(i) * 2.39996; vec3 v = place(uv + vec2(cos(a), sin(a)) * size * k) - p; float d = length(v);
          sum += max(dot(v / (d + .001), n) - .08, 0.) * smoothstep(reach * 1.6, reach * .4, d);
        }
        gl_FragColor.r = clamp(sum / float(uTaps) * 2.3, 0., 1.) * uStrength * smoothstep(70., 40., far);
      }`,
    });
    this.work = new ShaderPass(this.sketch);
  }

  /** The lens, and how much care to take: 0 taps switch it off. */
  lens(camera: PerspectiveCamera): void {
    const tall = Math.tan((camera.fov * Math.PI) / 360), u = this.sketch.uniforms;
    u.uSpan!.value.set(tall * camera.aspect, tall);
    u.uLens!.value.set(camera.near, camera.far);
  }
  set taps(n: number) {
    this.sketch.uniforms.uTaps!.value = n;
    this.uniforms.get("uOn")!.value = Math.min(1, n);
  }

  override setDepthTexture(texture: Texture): void {
    this.sketch.uniforms.uDepth!.value = texture;
  }
  override setSize(w: number, h: number): void {
    this.half.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.uniforms.get("uHalfSize")!.value.set(this.half.width, this.half.height);
    // The sketch reads the middle of real depth pixels. Between two of them the rounding would draw lines on the floor.
    this.sketch.uniforms.uSize!.value.set(w, h);
  }
  override update(renderer: WebGLRenderer): void {
    if (this.sketch.uniforms.uTaps!.value) this.work.render(renderer, null as never, this.half);
  }
}

/** The last touch: a soft shoulder for bright light, then the look's own balance of dark and light. Grim looks answer like film. */
class GradeEffect extends Effect {
  constructor() {
    const g = look.grade;
    super(
      "GradeEffect",
      /* glsl */ `
      ${SOUND_PIXEL}
      uniform float uDim; uniform float uHurt; uniform float uMute; uniform float uColor; uniform float uEdge; uniform vec3 uDark; uniform vec3 uLight;
      #ifdef FILM
      vec3 film(vec3 x){
        const mat3 A = mat3(.59719,.07600,.02840, .35458,.90834,.13383, .04823,.01566,.83777);
        const mat3 B = mat3(1.60475,-.10208,-.00327, -.53108,1.10813,-.07276, -.07367,-.00605,1.07602);
        x = A * x; x = (x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(B * x, 0., 1.);
      }
      #endif
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec3 c = sound(inputColor.rgb);
        #ifdef FILM
        c = film(c * FILM);
        #elif defined(TRUE_HUE)
        // Bright paint keeps its color: all three parts shrink together, and only real light sources turn white.
        float peak = max(c.r, max(c.g, c.b)); float held = peak < .78 ? peak : .78 + .22 * (1. - exp(-(peak - .78) * 2.6)); c *= held / max(peak, 1e-4); c = mix(c, vec3(1.), smoothstep(1.3, 3.2, peak) * .85);
        #else
        vec3 over = max(c - .82, 0.); c = min(c, .82) + .18 * (1. - exp(-over * 3.2)) + over * .02;
        #endif
        float l = dot(c, vec3(.2126,.7152,.0722));
        c = mix(vec3(l), c, uColor * (1. - .94 * uMute));
        c = mix(c * uDark, c * uLight, smoothstep(.02,.4,l));
        vec2 q = uv - .5; float r = length(q * vec2(1.05,1.1));
        c *= 1. - smoothstep(.45, 1., r) * uEdge;
        c = mix(c, vec3(.75,.02,.08) * (.35 + l), uHurt * .8 * smoothstep(.3,.75,r));
        outputColor = vec4(max(c * (1. - uDim), 0.), inputColor.a);
      }`,
      {
        blendFunction: BlendFunction.NORMAL,
        defines: new Map(g.film ? [["FILM", g.exposure.toFixed(3)]] : look.shade === "soft" ? [["TRUE_HUE", ""]] : []),
        uniforms: new Map<string, Uniform>([
          ["uDim", new Uniform(0)], ["uHurt", new Uniform(0)], ["uMute", new Uniform(0)], ["uColor", new Uniform(g.color)], ["uEdge", new Uniform(g.edge)],
          ["uDark", new Uniform(new Vector3(...g.dark))], ["uLight", new Uniform(new Vector3(...g.light))],
        ]),
      },
    );
  }
}

/** Beyond this nobody sees another pixel, but the graphics card draws them all. A little more than 2560 by 1440. */
const MOST_PIXELS = 4.4e6;
/** For small screens and tablets, whose chips have a tenth of the power. */
const PHONE_PIXELS = 1.6e6;

export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(42, 1, 0.15, 420);
  readonly cinema = new Cinema();
  private cinemaPass: EffectPass;
  /** Runs the passes that are usually off for one frame, so their shaders are there when a power needs them. */
  private rehearse = false;
  private composer: EffectComposer;
  private grade = new GradeEffect();
  private ink = look.ink ? new InkEffect() : null;
  private contact = look.contact ? new ContactEffect(look.contact) : null;
  private bloom: BloomEffect;
  private light: EffectPass;
  private plain: EffectPass;
  /** The same two, straight to the screen when nothing comes after them. On a small chip every pass less counts. */
  private last: { light: EffectPass; plain: EffectPass };
  private smooth: EffectPass;
  private copy = new CopyPass();
  private point = new Vector3();
  lost = false;
  onRestore?: () => void;
  warming = false;
  /** Holds the frame that a breaking world falls out of. */
  private still = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false });
  private camcorder = new CopyPass(this.still);
  /** Steps the picture down on machines that cannot keep up, and back when they can. */
  private speed: Pace;
  /** The canvas has to change its size. That empties it, so it waits for the start of the next frame. */
  private stale = false;
  private count = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.outputColorSpace = SRGBColorSpace;
    // Asking for errors makes the browser wait for every shader. While developing that is worth it.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.speed = new Pace(this.renderer.getContext() as WebGL2RenderingContext);
    this.scene.background = new Color(look.sky);
    this.camera.layers.enable(NO_REFLECTION);
    this.composer = new EffectComposer(this.renderer, { frameBufferType: HalfFloatType, multisampling: 0 });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (this.ink) this.composer.addPass(new EffectPass(this.camera, this.ink));
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: look.grade.bright, luminanceSmoothing: 0.25, intensity: look.grade.glow, radius: 0.7 });
    // The glow is blurred anyway. Finding the bright spots on a quarter of the pixels looks the same.
    this.bloom.luminancePass.resolution.scale = 0.5;
    const bright = this.bloom.luminancePass.fullscreenMaterial as ShaderMaterial;
    bright.fragmentShader = bright.fragmentShader.replace("void main(){", `${SOUND_PIXEL}void main(){`).replace("texture2D(inputBuffer,vUv);", "texture2D(inputBuffer,vUv);texel.rgb=sound(texel.rgb);");
    // One pass for all three: on a small graphics chip every pass over the whole picture costs memory traffic.
    this.light = new EffectPass(this.camera, ...(this.contact ? [this.contact] : []), this.bloom, this.grade);
    this.plain = new EffectPass(this.camera, this.grade);
    this.composer.addPass(this.light);
    this.composer.addPass(this.plain);
    this.camcorder.enabled = false;
    this.composer.addPass(this.camcorder);
    this.cinemaPass = new EffectPass(this.camera, this.cinema);
    this.composer.addPass(this.cinemaPass);
    this.cinema.snap = this.still.texture;
    this.composer.addPass(this.copy);
    this.smooth = new EffectPass(this.camera, new SMAAEffect({ preset: SMAAPreset.MEDIUM }));
    this.composer.addPass(this.smooth);
    this.last = { light: new EffectPass(this.camera, ...(this.contact ? [this.contact] : []), this.bloom, this.grade), plain: new EffectPass(this.camera, this.grade) };
    this.composer.addPass(this.last.light);
    this.composer.addPass(this.last.plain);
    for (const pass of [this.copy, this.smooth, this.last.light, this.last.plain]) pass.renderToScreen = true;
    if (!this.ink) {
      // Only the pass right after the scene reads depth, and it writes to another buffer. So it may read the original, and nothing has to be copied.
      this.composer.passes[0]!.needsDepthBlit = false;
      for (const pass of [this.light, this.last.light]) pass.setDepthTexture(this.composer.inputBuffer.depthTexture!);
    }
    this.resize();
    canvas.addEventListener("webglcontextlost", this.pause);
    canvas.addEventListener("webglcontextrestored", this.resume);
  }

  private pause = (event: Event) => {
    event.preventDefault();
    this.lost = true;
  };

  private resume = () => {
    this.lost = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.resize();
    this.onRestore?.();
  };

  private u(name: string) {
    return this.grade.uniforms.get(name)!;
  }

  /** Drains the color, for stopped time. */
  set mute(v: number) { this.u("uMute").value = v; }
  set dim(v: number) { this.u("uDim").value = v; }
  set hurt(v: number) { this.u("uHurt").value = v; }

  /** Keeps the next frame, so the world on it can break. */
  keepFrame(): void {
    this.camcorder.enabled = true;
  }

  /** Where a point of the world is on the screen, in screen heights from the middle. */
  onScreen(at: { x: number; y: number; z: number }, out: Vector2): Vector2 {
    const v = this.point.set(at.x, at.y, at.z).project(this.camera);
    return out.set((v.x / 2) * this.camera.aspect, v.y / 2);
  }

  resize(): void {
    if (this.lost) return;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const { phone } = this.speed;
    const level = LEVELS[this.speed.level]!, full = Math.min(window.devicePixelRatio || 1, phone ? 2 : 1.5);
    const dpr = Math.min(full, Math.sqrt((phone ? PHONE_PIXELS : MOST_PIXELS) / (w * h))) * (phone ? level.phone : level.scale);
    // A phone shows fewer pixels than it has, so every hard edge would be a staircase.
    this.smooth.enabled = this.speed.level < (phone ? 4 : 2);
    this.renderer.setDrawingBufferSize(w, h, dpr);
    this.composer.setSize(w, h, false);
    view.uView.value = [w * dpr, h * dpr];
    grain.tall = h * dpr;
    if (this.ink) this.ink.uniforms.get("uWidth")!.value = Math.max(1, (h * dpr) / 720);
    if (this.contact) this.contact.taps = level.taps;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.count = 0;
    this.stale = false;
  }

  /** What the player asked for in the menu. */
  set picture(picture: Picture) {
    this.speed.choose(picture);
    this.stale = true;
  }

  get level(): number {
    return this.speed.level;
  }

  draw(now: number): boolean {
    return !this.lost && (this.warming || this.speed.draw(now));
  }

  render(dt: number, t: number): void {
    if (this.stale) this.resize();
    // Shadows cost about a third of all draw calls.
    const { shadowMap } = this.renderer;
    const every = LEVELS[this.speed.level]!.shadows;
    shadowMap.autoUpdate = every === 1;
    shadowMap.needsUpdate = every > 1 && (shadowMap.needsUpdate || this.count++ % every === 0);
    if (this.contact && LEVELS[this.level]!.taps) this.contact.lens(this.camera);
    // Drawn films move on twos: lines and impact frames change twelve times a second, not sixty.
    this.cinema.seed = Math.floor(t * 14) % 97;
    this.cinemaPass.enabled = this.cinema.busy || this.rehearse;
    if (this.rehearse) this.camcorder.enabled = true;
    this.rehearse = false;
    // What comes after the colors decides where they are drawn to.
    const more = this.camcorder.enabled || this.cinemaPass.enabled || this.smooth.enabled, bright = this.speed.level < 3;
    this.light.enabled = more && bright;
    this.plain.enabled = more && !bright;
    this.last.light.enabled = !more && bright;
    this.last.plain.enabled = !more && !bright;
    this.copy.enabled = more && !this.smooth.enabled;
    this.composer.render(dt);
    this.camcorder.enabled = false;
  }

  /** Call once per frame with the time stamp of the browser and how long the processor worked on it. */
  tick(now: number, work: number): void {
    if (this.warming) this.speed.settle(now);
    else if (this.speed.tick(now, work)) this.stale = true;
  }

  /**
   * Starts building the shaders for something in the scene, also when it is hidden. The composer draws into a buffer of
   * its own, and three.js makes other shaders for that than for the screen, so the buffer has to be in place.
   */
  warm(root: Object3D): void {
    if (this.lost) return;
    const before = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.composer.inputBuffer);
    this.renderer.compile(root, this.camera, this.scene);
    this.renderer.setRenderTarget(before);
  }

  /** Resolves when the driver is done with every shader it was asked for, or after a few seconds. */
  async warmed(): Promise<void> {
    this.rehearse = true;
    const ready = () => this.renderer.info.programs?.every((p) => (p as unknown as { isReady(): boolean }).isReady()) ?? true;
    for (let i = 0; i < 100 && !ready(); i++) await new Promise((done) => setTimeout(done, 40));
  }

  /** Milliseconds per frame lately, and how sharp the picture is. */
  get frameMs(): number {
    return this.speed.mean;
  }
  get quality(): number {
    return LEVELS[this.speed.level]!.scale;
  }
  /** For tests: holds one level. */
  hold(level: number): void {
    this.speed.held = true;
    this.speed.level = level;
    this.resize();
  }

  /** Draws one frame aside and returns its middle square without the green behind it. */
  cutout(t: number): string | null {
    if (this.lost) return null;
    this.cinema.reset();
    this.render(0.016, t);
    const size = 512, side = Math.min(this.canvas.width, this.canvas.height);
    const paper = Object.assign(document.createElement("canvas"), { width: size, height: size });
    const pen = paper.getContext("2d", { willReadFrequently: true })!;
    pen.drawImage(this.canvas, (this.canvas.width - side) / 2, (this.canvas.height - side) / 2, side, side, 0, 0, size, size);
    const shot = pen.getImageData(0, 0, size, size), { data } = shot;
    let solid = 0;
    for (let i = 0; i < data.length; i += 4) {
      const other = Math.max(data[i]!, data[i + 2]!), green = data[i + 1]! - other;
      if (green < 30) {
        if (data[i + 3]) solid++;
        continue;
      }
      data[i + 3] = Math.max(0, 255 - Math.max(0, green - 45) * 4);
      data[i + 1] = other + 30;
    }
    // A busy graphics card sometimes hands over a frame with nobody in it.
    if (solid < size * size * 0.1) return null;
    pen.putImageData(shot, 0, 0);
    return paper.toDataURL("image/webp", 0.86);
  }

  dispose(): void {
    this.canvas.removeEventListener("webglcontextlost", this.pause);
    this.canvas.removeEventListener("webglcontextrestored", this.resume);
    this.composer.dispose();
    this.renderer.dispose();
  }
}
