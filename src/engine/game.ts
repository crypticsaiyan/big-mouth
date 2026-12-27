import { Color, Group, MathUtils, Mesh, Object3D, Quaternion, Vector2, Vector3, type Material } from "three";
import { clone as cloneBody } from "three/addons/utils/SkeletonUtils.js";
import { BOSSES, BOSS_ORDER, type BossId, type BossSpec } from "../../shared/bosses";
import { cleanShout, findRepeat, ideaKey, titleOf } from "../../shared/idea";
import { COUNTDOWN_MS, costOf, MANA, manaCost } from "../../shared/mana";
import { CALM, cheer, filled, HYPE, spendHype, unlocked, type Hype } from "../../shared/hype";
import { STOP_MS } from "../../shared/halt";
import { soundsLikePower } from "../../shared/scene";
import { hotIn } from "../../shared/hotWords";
import { tapesLine, type Tapes } from "../../shared/tapes";
import { isBig, resolveHit, statsFor, type Outcome } from "../../shared/power";
import { senseOf } from "../../shared/sense";
import type { Outfit } from "../../shared/outfit";
import type { Attack, Recipe } from "../../shared/recipe";
import { BOOST, BOOST_WORDS } from "../../shared/boosts";
import { EDGE, RIPOSTE } from "../../shared/duel";
import { FIST, FISTS, itemOf } from "../../shared/items";
import { afterOf, reasonOf } from "../../shared/reasons";
import { Boosted } from "./actors/boosted";
import type { BossActor } from "./actors/boss";
import type { Cast } from "./actors/cast";
import { freeBody, GRIP, heroClips, LEAPS, type Hero, type HeroPose } from "./actors/hero";
import { EDGE as FENCE, Runner } from "./actors/runner";
import { Sound } from "./audio/sound";
import { BossMoves } from "./bossMoves";
import { CameraMan, inside, type Shot } from "./camera";
import { Duel } from "./duel/duel";
import type { Studio } from "./duel/studio";
import type { Line, Score } from "./duel/types";
import { Marks } from "./fx/marks";
import { Particles } from "./fx/particles";
import { Popups, wordMesh, type WordMesh } from "./fx/popups";
import { warmUp } from "./fx/warm";
import { ELEMENT_COLOR, P } from "./gfx/palette";
import { Stage } from "./gfx/stage";
import { HudStore, type Escape, type ForgeSource, type Mode, type UsedEntry } from "./state";
import { SoloHands } from "./soloHands";
import { SoloRealm } from "./soloRealm";
import { performAttack, type ActWorld } from "./weapons/attacks";
import { buildWeapon, type BuiltWeapon } from "./weapons/builder";
import { Forging } from "./weapons/forging";
import { Omen } from "./weapons/omen";
import { readyOf, simmer } from "./weapons/moves/plays";
import type { Desk } from "./world/pressDesk";
import { SIZE } from "./world/size";
import type { World } from "./world/world";

export interface ForgeAnswer {
  recipe: Recipe;
  inventor: string;
  worldFirst: boolean;
  source: ForgeSource;
}

/** No attack at all, or something nobody should say. */
export type NoAnswer = "nonsense" | "refused";

export interface GameHooks {
  /** Turns an idea into a recipe. Must always answer: the caller handles timeouts and fallbacks. `raw` is the shout before cleaning, see shared/sense.ts. */
  forge(shout: string, key: string, final: boolean, raw: string): Promise<ForgeAnswer | NoAnswer>;
  onUsed(entry: UsedEntry): void;
  onRepeat(shout: string, original: string): void;
  onBossDown(bossId: BossId, used: UsedEntry[]): void;
  onLost(): void;
}

/** After this long the trial boss loses its temper. It does not end the fight. */
const TRIAL_SECONDS = 60;
/** What the giant screen yells while a weapon flies. The caption under it lists the tags that bosses are weak to. */
const CALLS: Record<Attack, string> = {
  swing: "Big swing!", throw: "Incoming!", shoot: "Open fire!", drop: "Look up!", beam: "Full beam!",
  swarm: "Swarm!", bomb: "Tick tock!", trap: "Mind the step!", charge: "Full speed!", guard: "Shields up!", power: "Oh no!",
};
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

type Act = { entry: UsedEntry; recipe: Recipe; weapon: BuiltWeapon; windup: number; time: number; step: ((dt: number) => boolean) | null; outcome: Outcome; final: boolean };

export class Game {
  readonly hud = new HudStore();
  readonly sound = new Sound();
  readonly stage: Stage;
  readonly arena: World;
  readonly cam: CameraMan;
  private particles = new Particles();
  private popups = new Popups();
  private marks = new Marks();
  private weapons = new Group();
  private hero: Hero;
  private dressing = 0;
  /** Said by the boss at the start instead of its own line, when the hero wears something silly. */
  remark: string | null = null;
  /** Words from the news that hit harder today, see shared/hotWords.ts. */
  hot: readonly string[] = [];
  /** What the boss knows from earlier visits, see shared/tapes.ts. */
  private tapes: Tapes | null = null;
  private told = false;
  private closet = false;
  private spin = 0;
  private runner: Runner;
  private desk: Desk;
  private boss!: BossActor;
  private spec: BossSpec = BOSSES.rustalot;
  private moves!: BossMoves;
  private actors = new Map<BossId, BossActor>();

  private time = 0;
  private freeze = 0;
  private slowmo = 1;
  private slowFor = 0;
  private safe = 0;
  /** True while the player is typing or speaking a word. */
  thinking = false;
  /** 0 to 1 microphone level. Opens the hero's mouth. */
  loudness = 0;

  private forging: { anim: Forging; entry: { shout: string; key: string; started: number }; answer: ForgeAnswer | null } | null = null;
  private queued: string | null = null;
  private act: Act | null = null;
  /** The winning weapon keeps falling, burning or buzzing after the knockout. */
  private outro: Act | null = null;
  private returning: { word: WordMesh; key: string; t: number; to: Vector3; from: Vector3 } | null = null;
  private clock = 0;
  private breath = 1;
  private mana: number = MANA.start;
  /** How much the crowd wants a big attack. Every boss starts it again. */
  private hype: Hype = CALM;
  /** Seconds for which only the hero moves, and what time it was when the clock stopped. */
  private stopped = 0;
  private stoodAt = 0;
  private omen: Omen | null = null;
  private phaseTime = 0;
  private talkFor = 0;
  private mumble = 0;
  private realVoice: AnalyserNode | null = null;
  private burn = 0;
  private frozen = 0;
  private best: UsedEntry | null = null;
  private impactFor = 0;
  private hurtGlow = 0;
  /** Glow on the boss after a gift, 0 to 1. */
  private fed = 0;
  private ids = 0;
  /** How many attacks had their escape spelled out. */
  private coached = 0;
  private disposed = false;
  /** Set while the opponent is another player instead of a boss. */
  duel: Duel | null = null;
  /** What makes the hero stronger in a boss fight. A match keeps its own. */
  private boosts: Boosted | null = null;
  /** Things to hold in a boss fight, and the words they came from. */
  private hands!: SoloHands;
  private realm: SoloRealm;
  private handled = new Map<string, Act>();
  private squared = 0;
  /** Seconds in which a blow is sent back, and until the arms are free again. */
  private parrying = 0;
  private parryRest = 0;
  private heroOffset = new Vector3();
  private pose: HeroPose = "none";
  private poseTime = 0;
  /** Ideas from all bosses this run. The no-repeat rule spans the whole show. */
  private get usedKeys() {
    return this.hud.get().used.map((u) => u.key);
  }

  constructor(canvas: HTMLCanvasElement, private hooks: GameHooks, private cast: Cast & { first: Hero }) {
    this.stage = new Stage(canvas);
    this.hero = cast.first;
    this.runner = new Runner(this.hero);
    const { scene, camera } = this.stage;
    this.arena = cast.kit.world(scene, this.stage.renderer);
    this.desk = cast.kit.desk();
    this.cam = new CameraMan(camera);
    scene.add(this.hero.root, this.particles.root, this.popups.root, this.marks.root, this.weapons, this.desk.root);
    this.hands = this.solo();
    this.realm = new SoloRealm({ stage: this.stage, arena: this.arena, particles: this.particles, hud: this.hud, sound: this.sound });
    this.summon("rustalot");
    this.wake(this.hero);
    this.title();
    let last = performance.now();
    this.stage.renderer.setAnimationLoop((now) => {
      if (this.disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const began = performance.now();
      this.frame(dt);
      this.stage.tick(now, performance.now() - began);
    });
    void warmUp(this.stage, () => this.disposed);
  }

  private solo(): SoloHands {
    const { particles, sound, cam, marks } = this, game = (): Game => this;
    return new SoloHands({ root: this.weapons, particles, sound, cam, marks, camera: this.stage.camera }, {
      cam, cover: this.arena.cover, hud: this.hud,
      hero: {
        get hero() { return game().hero; },
        get runner() { return game().runner; },
        get occupied() { return game().act !== null; },
        get squared() { return game().squared; },
        set squared(seconds) { game().squared = seconds; },
        toward: (out) => out.copy(this.hands.point().at),
      },
      live: () => this.hud.get().phase === "fight" && !this.staged,
      boss: () => ({ at: this.foot(new Vector3()), tall: this.boss.height, wide: this.boss.height * 0.26 }),
      hit: (id, share, at, last) => {
        const act = this.handled.get(id)!, kills = this.hud.get().bossHp <= Math.max(1, Math.round(act.outcome.amount * share));
        this.hud.set({ hit: this.hud.get().hit + 1 });
        this.strike(act, share, at, last || kills);
      },
      punched: (step, at) => {
        const amount = Math.round(FISTS[step]!.hurts * 9 * (this.boosts?.deals ?? 1) * this.realm.deals * this.realm.fists), hud = this.hud.get(), last = step === FISTS.length - 1;
        // Bare hands make it weak. The last blow has to be a word.
        this.hud.set({ bossHp: Math.max(1, hud.bossHp - amount), hit: hud.hit + 1 });
        this.mana = Math.min(MANA.full, this.mana + FIST.mana);
        this.excite(last ? HYPE.combo : 0.4);
        this.popups.add(String(amount), at.clone().add(new Vector3(Math.sin(++this.numbers * 2.4) * 0.9, 0.7, 0)), P.tooth, last ? 0.56 : 0.4);
        this.particles.impact(at, last ? 1.6 : 0.9, P.tooth);
        this.sound.smack(last ? 1.1 : 0.7);
        this.cam.shake(last ? 0.25 : 0.1);
        this.freeze = Math.max(this.freeze, last ? 0.05 : 0.02);
        for (const m of this.boss.skin) m.matter.uFlash.value = 0.5;
      },
      note: (text, at) => this.popups.add(text, at, P.dull, 0.46, 1.1, 1),
    });
  }

  private wake(hero: Hero): void {
    hero.legs.onStep = (at, running) => {
      if (!this.live) return;
      const size = hero.root.scale.x / 1.12;
      if (size > 1.3) {
        // Whoever has grown is heard and felt as well.
        this.sound.footstep(0.8 + running * 0.4);
        this.cam.shake(0.05 + running * 0.05);
        this.particles.ring(at.clone().setY(0.08), 2.4 + running, P.tooth, 0.3);
        return this.particles.burst({ at: at.clone().setY(0.12), bit: "puff", count: 4, color: [P.tooth, P.dust], speed: 3.4, size: 0.42, gravity: 0, drag: 4, grow: 1.5, life: 0.4 });
      }
      this.sound.footstep(0.25);
      if (running > 0.6) this.particles.burst({ at: at.clone().setY(0.06), bit: "puff", count: 1, color: P.tooth, speed: 1.6, size: 0.2, gravity: 0, drag: 4, grow: 1.5, life: 0.28 });
    };
  }

  /** New clothes, put on between two frames. The last choice wins when somebody clicks fast. */
  async dress(outfit: Outfit): Promise<void> {
    const turn = ++this.dressing;
    const hero = await this.cast.hero(outfit);
    if (turn !== this.dressing || this.disposed) return;
    const { root } = this.hero;
    hero.root.position.copy(root.position);
    hero.root.rotation.copy(root.rotation);
    this.stage.scene.remove(root);
    freeBody(root);
    this.stage.scene.add(hero.root);
    this.runner.become(hero);
    this.wake(hero);
    this.hero = hero;
    hero.settle();
    if (this.closet) hero.rig.play(heroClips.cheer);
  }

  /** The dressing room: the camera comes close and the hero turns with the hand. */
  fitting(open: boolean): void {
    if (this.closet === open) return;
    this.closet = open;
    this.spin = 0;
    this.poster(0.5);
  }

  /** Turns the hero in the dressing room. */
  turn(by: number): void {
    this.spin += by;
  }

  dispose(): void {
    this.disposed = true;
    this.sound.stopMusic();
    this.stage.renderer.setAnimationLoop(null);
    this.stage.dispose();
  }

  /* ---------------- show flow ---------------- */

  private summon(id: BossId): void {
    this.downs = 0;
    if (this.boss) this.stage.scene.remove(this.boss.root);
    let actor = this.actors.get(id);
    if (!actor) {
      actor = this.cast.boss(id);
      this.actors.set(id, actor);
    }
    this.boss = actor;
    this.spec = BOSSES[id];
    actor.root.position.set(0, 0, 0);
    actor.root.rotation.set(0, 0, 0);
    actor.damage(0);
    actor.arm?.(true);
    // A giant is heard and felt with every step.
    actor.legs.onStep = (at, running) => {
      const { phase } = this.hud.get();
      if (phase === "title" || phase === "interview") return;
      this.sound.footstep(1 + running);
      this.cam.shake(0.1 + running * 0.1);
      this.particles.burst({ at: at.clone().setY(0.15), bit: "puff", count: 2 + Math.round(running * 3), color: [P.tooth, P.dust], speed: 4 + running * 3, size: 0.5, gravity: 0, drag: 4, grow: 1.4, life: 0.4 });
    };
    actor.rig.stop(0.01);
    for (const m of actor.skin) m.matter.uStatus.value = 0;
    this.stage.scene.add(actor.root);
  }

  private clearFight(): void {
    this.hands.clear();
    this.handled.clear();
    this.boosts?.clear();
    this.boosts = null;
    this.parrying = this.parryRest = 0;
    this.duel?.dispose();
    this.duel = null;
    this.moves?.stop();
    this.realm.clear();
    this.marks.clear();
    this.popups.clear();
    this.outro?.weapon.dispose();
    this.outro = null;
    this.weapons.clear();
    this.omen?.end();
    this.omen = null;
    this.forging?.anim.cancel();
    this.returning?.word.dispose();
    this.forging = this.act = this.returning = null;
    this.queued = null;
    this.heroOffset.set(0, 0, 0);
    this.burn = this.frozen = this.fed = this.impactFor = this.white = 0;
    this.stage.cinema.reset();
    this.hud.set({ cut: null, boosts: [], rivalBoosts: [], edge: false });
    this.desk.root.visible = false;
    this.setPose("none");
  }

  title(): void {
    this.clearFight();
    this.summon("rustalot");
    this.boss.root.visible = false;
    this.sound.stopMusic();
    this.hud.set({ phase: "title", used: [], hp: 100, busy: null, banner: null, bossLine: null, timeLeft: null });
    this.arena.screen.show({ kind: "blank" });
    this.arena.gape = 1;
    this.arena.crowd.mood = 0.3;
    // The hero stands on the crossing with the big screen behind, looking at whoever opened the page.
    this.runner.reset(0, 5, -0.25);
    this.phaseTime = 0;
    this.closet = false;
    this.poster(1);
  }

  /** Which way the window stood when the picture was composed. */
  private tall = false;
  /** The picture behind the title and the dressing room. */
  private poster(time: number): void {
    const tall = (this.tall = this.stage.camera.aspect < 1);
    const [to, look, fov] = this.closet
      ? tall ? [new Vector3(0, 1.35, 9.6), new Vector3(0, 0.55, 5), 40] as const : [new Vector3(0.2, 1.45, 9.9), new Vector3(1.0, 1.16, 5), 37] as const
      : tall ? [new Vector3(0, 1.0, 10.8), new Vector3(0, 0.15, 5), 46] as const : [new Vector3(-0.9, 0.62, 8.9), new Vector3(-1.15, 1.72, 5), 44] as const;
    this.cam.play({ from: time < 1 ? this.stage.camera.position.clone() : to.clone(), to: to.clone(), look: look.clone(), fov, time, hold: true });
  }

  /** A match against another player. Resolves when both have been dressed and photographed. */
  async face(line: Line, score: Score): Promise<Duel> {
    const other = await this.cast.hero(score.players[1 - score.seat]!.outfit);
    this.closet = false;
    this.clearFight();
    this.boss.root.visible = false;
    this.stage.scene.add(other.root);
    this.wake(other);
    this.best = null;
    this.phaseTime = 0;
    this.breath = 1;
    this.arena.gape = 0.12;
    other.root.visible = false;
    this.photograph(this.hero, (face) => this.hud.set({ face }));
    let theirs: string | null = null;
    this.photograph(other, (face) => (theirs = face));
    const duel = new Duel(this.studio(), line, score, this.hero, this.runner, other, () => ++this.ids);
    duel.portraits(theirs);
    this.duel = duel;
    return duel;
  }

  private studio(): Studio {
    const { stage, arena, cam, cast, hud, sound, particles, popups, marks, weapons } = this;
    return {
      stage, arena, cam, cast, hud, sound, particles, popups, marks, weapons,
      impact: (seconds, flip) => this.impact(seconds, flip),
      flash: (amount) => (this.white = amount),
      rays: (amount) => (this.raysFor = amount),
      freeze: (seconds) => (this.freeze = Math.max(this.freeze, seconds)),
      slowDown: (rate, seconds) => this.slowDown(rate, seconds),
      breathe: (amount) => (this.breath = Math.min(1, this.breath + amount)),
      pain: (amount) => (this.hurtGlow = amount),
      banner: (top, text, tone, sub, quiet) => this.banner(top, text, tone, sub, quiet),
    };
  }

  /** Shoots a shouting hero against a green sheet, for the film strips and the health bar. */
  private photograph(hero: Hero, done: (face: string) => void, tries = 4): void {
    const { scene, camera } = this.stage;
    const { root, rig } = hero;
    hero.mouth = 1;
    root.visible = true;
    for (let i = 0; i < 12; i++) hero.update(0.05, this.time);
    root.updateMatrixWorld(true);
    const hidden: Object3D[] = [];
    scene.traverseVisible((o) => {
      if ("material" in o) hidden.push(o);
    });
    root.traverse((o) => void hidden.splice(hidden.indexOf(o) >>> 0, 1));
    for (const o of hidden) o.visible = false;
    const sky = scene.background, { fog } = scene;
    scene.background = new Color(0, 0.5, 0);
    scene.fog = null;
    // Measured from the head itself, which may be looking up at a giant right now.
    const hood = rig.get("hood"), { fov } = camera;
    camera.position.copy(hood.localToWorld(new Vector3(0.42, 0.22, 1.75)));
    camera.lookAt(hood.localToWorld(new Vector3(0, 0.25, 0)));
    camera.fov = 26;
    camera.updateProjectionMatrix();
    const face = this.stage.cutout(this.time);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    for (const o of hidden) o.visible = true;
    scene.background = sky;
    scene.fog = fog;
    if (face) done(face);
    else if (tries > 1) this.photograph(hero, done, tries - 1);
  }

  begin(mode: Mode, bossIndex = 0): void {
    this.closet = false;
    this.clearFight();
    const id = BOSS_ORDER[bossIndex]!;
    this.summon(id);
    this.boss.root.visible = true;
    const hp = mode === "trial" ? 1900 : this.spec.hp;
    this.hero.rival = false;
    this.boosts = new Boosted(this.hero, this.runner, { root: this.weapons, particles: this.particles }, () => this.hud.set({ boosts: this.boosts?.chips ?? [] }));
    this.boosts.things = () => [...(this.forging?.anim.shown ?? []), ...(this.act && !this.staged ? [this.act.weapon.root] : []), ...[this.hands.held].filter((o) => o !== undefined)];
    const game = (): Game => this;
    this.moves = new BossMoves(this.boss, {
      // A boss goes for one of those who look alike, and does not know if it is the right one.
      runner: {
        get at() { return game().boosts?.guess.at ?? game().runner.at; },
        get vel() { return game().runner.vel; },
        get untouchable() { return game().runner.untouchable; },
      }, marks: this.marks, particles: this.particles, sound: this.sound, cam: this.cam, weapons: this.weapons, cover: this.arena.cover,
      ammo: () => this.ammo(), junk: () => this.desk.junk(this.spec.id), hurt: (amount, from) => this.hurtHero(amount, from), warn: (way) => this.coach(way),
      crashed: () => {
        this.banner("Straight into the scenery", "Dazed!", P.bulb, "Everything you say hits harder while it is down.");
        this.sound.cheer(1.2);
        this.arena.crowd.cheer(1);
      },
    }, [0.85, 1, 1.12][bossIndex]!, bossIndex === 0);
    this.mana = MANA.start;
    this.hype = CALM;
    this.stopped = 0;
    this.drip.seconds = 0;
    this.hud.set({
      phase: "intro", mode, mana: MANA.start, bossId: id, bossIndex, bossHp: hp, bossHpMax: hp, breath: 1, busy: null, shield: 0,
      hp: bossIndex === 0 ? 100 : Math.min(100, this.hud.get().hp + 45),
      used: bossIndex === 0 ? [] : this.hud.get().used, timeLeft: mode === "trial" ? TRIAL_SECONDS : null, bossLine: null, banner: null, escape: null, caught: null, anger: 0,
    });
    if (bossIndex === 0) this.coached = 0;
    this.best = null;
    this.arena.cover.reset();
    this.runner.reset(1, SIZE.start, Math.PI);
    this.photograph(this.hero, (face) => this.hud.set({ face }));
    this.cam.locked = !this.cam.held;
    this.cam.face(Math.PI);
    this.phaseTime = 0;
    this.told = false;
    this.clock = TRIAL_SECONDS;
    this.arena.gape = 0.12;
    this.arena.screen.show({ kind: "boss", name: this.spec.name, title: this.spec.title });
    this.arena.crowd.mood = 0.45;
    this.sound.startMusic();
    this.sound.intensity = 0.35;
    this.boss.rig.play(this.boss.clips.enter);
    this.cam.play({ from: new Vector3(-6.5, 1.7, 9.5), to: new Vector3(-4.6, 2.3, 8.4), look: new Vector3(0, 6.5, -4), lookTo: new Vector3(0, 3.6, 0), fov: 48, time: 1.0, hold: true });
  }

  private setPhase(phase: ReturnType<HudStore["get"]>["phase"]): void {
    this.phaseTime = 0;
    this.hud.set({ phase });
  }

  private banner(top: string, text: string, tone: string = P.bulb, sub?: string, quiet = false): void {
    this.hud.set({ banner: { id: ++this.ids, top, text, tone, sub, quiet } });
  }

  /** The boss has watched the tapes of this player. That may take until after the bell. */
  study(tapes: Tapes | null): void {
    this.tapes = tapes?.favorites.length ? tapes : null;
    this.hud.set({ guards: this.tapes?.favorites.map(titleOf) ?? [] });
  }

  say(text: string, seconds?: number): void {
    this.talkFor = seconds ?? 0.5 + text.length * 0.05;
    this.hud.set({ bossLine: { id: ++this.ids, text } });
  }

  /** Finish the fight now: the crowd demands the last word. */
  private lastWord(top: string): void {
    this.realm.clear();
    this.hands.clear();
    this.moves.stop();
    this.moves.dazed = 0;
    this.setPhase("final");
    this.hud.set({ bossHp: 0, timeLeft: null, escape: null });
    this.boss.damage(2);
    this.boss.rig.play(this.boss.clips.dizzy);
    this.say(this.spec.finalWord, 2.2);
    this.banner(top, "Final word", P.lip, "Say one last new thing. Make it count.");
    this.arena.screen.show({ kind: "word", word: "Finish it!", note: "One last new idea", tone: P.lip });
    this.arena.crowd.mood = 0.85;
    this.sound.bell();
    this.sound.cheer(1);
    this.sound.intensity = 1;
    this.slowDown(0.35, 0.9);
  }

  private knockout(entry: UsedEntry): void {
    this.realm.clear();
    this.setPhase("ko");
    this.boosts?.clear();
    this.boss.rig.play(this.boss.clips.fall);
    this.arena.screen.show({ kind: "ko", word: entry.name });
    this.banner(`By ${entry.name}`, "Shut up!", P.bulb);
    this.arena.crowd.mood = 1;
    this.arena.crowd.cheer(1.2);
    this.sound.cheer(1.6);
    this.sound.bell();
    this.slowDown(0.22, 1.5);
    this.hero.rig.play(heroClips.cheer);
    const f = this.facing(new Vector3());
    // Always past the hero's right shoulder, so nothing blocks the fall.
    this.shot({ from: new Vector3(f.x * 9.4 + f.z * 6.6, 1.7, f.z * 9.4 - f.x * 6.6), to: new Vector3(f.x * 12 + f.z * 5.2, 3.6, f.z * 12 - f.x * 5.2), look: new Vector3(0, 2.4, 0), lookTo: new Vector3(0, 1.3, -1), fov: 46, time: 2.6, hold: true });
    this.hooks.onBossDown(this.spec.id, this.hud.get().used.filter((u) => u.bossId === this.spec.id));
  }

  /** A scripted shot in boss coordinates. Kept inside the walls wherever the boss stands. */
  private shot(s: Shot, fromHere = false): void {
    const at = this.boss.root.position;
    for (const v of [fromHere ? null : s.from, s.to, s.look, s.lookTo]) v?.add(new Vector3(at.x, 0, at.z));
    this.cam.play(inside(s));
  }

  private endOutro(): void {
    this.outro?.weapon.dispose();
    this.outro = null;
    this.setPose("none");
    this.heroOffset.set(0, 0, 0);
  }

  /** Slow-motion orbit over the wreck while the recap card is up. */
  private recap(): void {
    this.endOutro();
    this.setPhase("recap");
    this.shot({ from: new Vector3(-8, 3.4, 8), to: new Vector3(8, 4.6, 7), look: new Vector3(0, 1.4, -1), fov: 44, time: 14, hold: true });
    this.particles.confetti(this.boss.root.position.clone().setY(9), 100);
  }

  /** Boss at a desk full of microphones, giant screen behind. */
  startInterview(): void {
    if (this.duel) return this.sorePlayer(this.duel);
    this.clearFight();
    this.setPhase("interview");
    this.boss.root.visible = true;
    this.boss.root.position.set(0, this.spec.id === "champion" ? 0.6 : 0, 0);
    this.boss.root.rotation.set(0, 0, 0);
    this.boss.damage(1);
    this.boss.arm?.(false);
    this.boss.rig.play(this.boss.clips.sit);
    this.desk.root.visible = true;
    this.sound.intensity = 0.1;
    this.arena.crowd.mood = 0.12;
    this.arena.screen.show({ kind: "talk", name: this.spec.name });
    this.cam.play({ from: new Vector3(3.2, 3.9, 13), to: new Vector3(0.6, 3.7, 10.4), look: new Vector3(0, 4.4, 0), lookTo: new Vector3(0, 3.85, 0), fov: 44, fovTo: 40, time: 3.5, hold: true });
  }

  /** The same desk for a player who lost. */
  private sorePlayer(duel: Duel): void {
    duel.interview();
    this.outro = null;
    this.popups.clear();
    this.weapons.clear();
    this.desk.root.visible = true;
    this.sound.intensity = 0.1;
    this.arena.crowd.mood = 0.12;
    this.arena.screen.show({ kind: "talk", name: duel.loser.name });
    this.cam.play({ from: new Vector3(3.2, 3.9, 12), to: new Vector3(0.6, 3.9, 9.4), look: new Vector3(0, 4.2, 0), lookTo: new Vector3(0, 3.75, 0), fov: 44, fovTo: 40, time: 3.5, hold: true });
  }

  /** Back from the desk to the result. */
  podium(): void {
    if (!this.duel) return;
    this.hush();
    this.desk.root.visible = false;
    this.duel.podium();
  }

  /** A press photo of the loser at the desk, for the wall and as the first frame of a film. */
  async headshot(): Promise<Blob | null> {
    const { duel } = this;
    if (!duel) return null;
    const { camera } = this.stage;
    const lens = [camera.position.clone(), camera.quaternion.clone(), camera.fov] as const;
    camera.position.set(0, 4.0, 9.6);
    camera.lookAt(0, 3.85, 0);
    camera.fov = 33;
    camera.updateProjectionMatrix();
    duel.speak(0.7, 0.016);
    const photo = this.stage.press(this.time);
    camera.position.copy(lens[0]);
    camera.quaternion.copy(lens[1]);
    camera.fov = lens[2];
    camera.updateProjectionMatrix();
    return photo;
  }

  /** Straight-on headshot at the desk, used by scripts/portraits.mjs. */
  portrait(): void {
    this.talkFor = 60;
    this.cam.play({ from: new Vector3(0, 4.1, 11.4), to: new Vector3(0, 4.1, 11.4), look: new Vector3(0, 3.95, 0), fov: 33, time: 1, hold: true });
  }

  /** The screen behind the boss shows the weapon being complained about. Lip sync: pass an analyser when real audio is playing, or nothing for gibberish. */
  talk(line: string, seconds: number, voice: AnalyserNode | null = null): void {
    const said = line.toLowerCase();
    const { used, duel } = this.hud.get();
    const exhibit = [...used, ...(duel?.spent ?? [])].find((u) => said.includes(u.name.toLowerCase()))?.name;
    this.duel?.rant();
    this.realVoice = voice;
    this.talkFor = seconds;
    this.arena.screen.show({ kind: "talk", name: this.duel?.loser.name ?? this.spec.name, exhibit });
    if (Math.random() < 0.6) this.flashbulbs();
  }

  hush(): void {
    this.talkFor = 0;
    this.realVoice = null;
  }

  private flashbulbs(): void {
    this.sound.camera();
    this.arena.pop((Math.random() - 0.5) * 8, 4, 7, "#ffffff", 90);
  }

  private lose(): void {
    this.realm.clear();
    this.setPhase("lost");
    this.calm();
    this.hands.clear();
    this.boosts?.clear();
    this.moves.stop();
    this.forging?.anim.cancel();
    this.act?.weapon.dispose();
    this.returning?.word.dispose();
    this.forging = this.act = this.returning = null;
    this.queued = null;
    this.setPose("none");
    this.heroOffset.set(0, 0, 0);
    this.hud.set({ busy: null, escape: null, caught: null, cut: null });
    this.stage.cinema.reset();
    this.boss.rig.play(this.boss.clips.taunt);
    this.say(pick(["Speechless. Typical.", "And the mouth is CLOSED!", "Tell your friends. Oh wait. You can't."]), 3);
    this.sound.gasp();
    this.arena.crowd.mood = 0.1;
    this.sound.intensity = 0.2;
    this.hero.rig.play(heroClips.fallen);
    this.hooks.onLost();
  }

  /** How often the hero went down against this boss. */
  private downs = 0;

  /** Back on your feet, but the boss had time to rest: a fifth of its strength returns, then less each time, so nobody is stuck forever. */
  secondWind(): void {
    this.hero.rig.stop(0.3);
    const { bossHp, bossHpMax } = this.hud.get();
    this.hud.set({ hp: 70, bossLine: null, bossHp: Math.min(bossHpMax, Math.round(bossHp + bossHpMax * ([0.2, 0.12, 0.05][this.downs++] ?? 0))) });
    this.setPhase("fight");
    this.moves.brain.delay(2.5);
    this.safe = 2;
    this.sound.intensity = 0.6;
    this.arena.crowd.mood = 0.5;
    this.banner("The crowd wants more", "Get up!", P.teal);
  }

  /* ---------------- shouting ---------------- */

  private get live() {
    const { phase } = this.hud.get();
    return phase === "fight" || phase === "final";
  }

  /** -1 to 1 on both axes, seen from the camera: x right, y forward. */
  steer(x: number, y: number): void {
    this.runner.want.x = x;
    this.runner.want.y = y;
  }

  /** A key pressed a moment too early still counts once the hero is free to move. */
  private early: { key: "jump" | "roll"; left: number } | null = null;

  private replay(dt: number): void {
    if (!this.early) return;
    this.early.left -= dt;
    const { key, left } = this.early;
    this.early = null;
    if (left > 0) this[key](left);
  }

  jump(left = 0.2): void {
    if (!this.live || this.duel?.mash()) return;
    if (this.runner.jump()) this.sound.jump();
    else this.early = { key: "jump", left };
  }

  roll(left = 0.2): void {
    if (!this.live) return;
    if (this.duel?.locked) return void this.duel.mash();
    const cost = this.runner.roll(this.cam.yaw, this.breath);
    if (!cost) {
      this.early = { key: "roll", left };
      return;
    }
    this.breath = Math.max(0, this.breath - cost);
    this.sound.whoosh(0.6);
    this.puff(6);
  }

  /** Behind the boss, with a better word on the tongue. */
  private teleport(): void {
    const { at } = this.runner, boss = this.bossAim(new Vector3()).setY(0), to = boss.clone().sub(at).setY(0);
    if (to.lengthSq() < 0.01) to.set(0, 0, -1);
    to.setLength(4).add(boss);
    if (Math.hypot(to.x, to.z) > FENCE) to.sub(boss).applyAxisAngle(new Vector3(0, 1, 0), Math.PI / 2).add(boss);
    const yaw = Math.atan2(boss.x - to.x, boss.z - to.z);
    this.runner.warp(to, yaw);
    this.cam.cut(yaw);
    this.sound.whoosh(0.9);
    this.hud.set({ edge: true });
  }

  /** Space held down. It only matters while flying. */
  climb(up: boolean): void {
    this.runner.want.up = up;
  }

  /** Arms up. In the last blink before a blow lands it goes back where it came from. */
  parry(): void {
    if (!this.live || this.breath < 0.08) return;
    if (this.duel) {
      if (this.duel.parry()) this.breath -= 0.14;
      return;
    }
    if (this.parryRest > 0 || this.runner.stun > 0 || this.runner.busy || LEAPS.has(this.pose)) return;
    this.parrying = 0.26;
    this.parryRest = 0.75;
    this.breath = Math.max(0, this.breath - 0.14);
    this.hero.rig.play(heroClips.parry);
    this.sound.blade();
  }

  /** The left button: use what is in the hands. */
  attack(down: boolean): void {
    if (down && !this.live) return;
    if (this.duel) this.duel.attack(down);
    else this.hands.pull(down);
  }
  /** E: swap what is in the hand for what lies there, or dive while flying. */
  grab(): void {
    if (!this.live) return;
    if (this.duel) this.duel.grab();
    else this.hands.grab();
  }

  /** The mouse was caught or let go. With it the player aims, without it the camera does. */
  aim(byHand: boolean): void {
    this.cam.held = byHand;
    this.cam.locked = !byHand;
    this.hud.set({ locked: !byHand });
  }

  look(dx: number, dy: number): void {
    if (this.live) this.cam.turn(dx, dy);
  }

  /** Lock-on keeps the boss in view. */
  toggleLock(): void {
    this.cam.locked = !this.cam.locked;
    this.hud.set({ locked: this.cam.locked });
  }

  private puff(count: number): void {
    this.particles.burst({ at: this.heroBase(new Vector3()).setY(0.1), bit: "puff", count, color: P.tooth, speed: 4, size: 0.45, gravity: 0, drag: 4, grow: 1.4, life: 0.35 });
  }

  /** The crowd liked that. */
  private excite(points: number): void {
    const was = unlocked(this.hype);
    this.hype = cheer(this.hype, points);
    if (was || !unlocked(this.hype)) return;
    this.sound.ready();
    this.sound.cheer(1.1);
    this.arena.crowd.cheer(1);
    this.popups.add("Mega ready!", this.heroBase(new Vector3()).setY(this.runner.at.y + 2.8), P.bulb, 0.6, 1.6, 1);
  }
  /** Not wanted yet. The word stays free. */
  private shut(name: string): void {
    const spent = this.hype.used >= HYPE.most;
    this.sound.buzz();
    this.banner(spent ? "Two big ones are all you get" : "The crowd wants a show first", name, P.lip, spent ? "Win it with your hands and small words." : `Hype ${Math.round(filled(this.hype) * 100)}%. Dodge late, parry, land combos.`);
    this.hud.set({ shut: this.hud.get().shut + 1 });
  }

  /** Too tired for this word. It stays free. */
  private dry(name: string, need: number): void {
    const have = Math.floor(this.mana);
    this.sound.buzz();
    this.banner("Not enough mana", name, P.lip, `Needs ${need}, you have ${have}. Wait ${Math.max(1, Math.ceil((need - have) / MANA.rate))} s, or parry.`);
    this.hud.set({ dry: this.hud.get().dry + 1 });
  }

  /** No attack at all. Nothing appears, and the breath is gone. */
  private babble(name: string): void {
    const final = this.hud.get().phase === "final";
    if (!final) this.mana = Math.max(0, this.mana - MANA.waste);
    this.sound.buzz();
    this.banner("That is no attack", name, P.lip, final ? "Say something that hurts." : `${MANA.waste} mana gone. Say something that hurts.`);
    this.hud.set({ dry: this.hud.get().dry + 1 });
  }

  /** The whole game goes through here. Returns false when the shout was not usable. */
  shout(raw: string): boolean {
    if (this.duel) return this.duel.shout(raw);
    const { phase, used } = this.hud.get();
    if (phase !== "fight" && phase !== "final") return false;
    const shout = cleanShout(raw);
    if (shout.length < 2) return false;
    if (this.forging || this.act || this.returning) {
      this.queued = raw;
      return true;
    }
    if (senseOf(raw) === "nonsense") {
      this.babble(titleOf(shout));
      return true;
    }
    const key = ideaKey(shout);
    const repeat = findRepeat(key, this.usedKeys);
    if (repeat) {
      this.repeat(shout, used.find((u) => u.key === repeat)?.name ?? repeat, repeat);
      return true;
    }
    const plain = costOf(shout);
    if (phase !== "final" && !unlocked(this.hype) && (plain === null ? soundsLikePower(shout) : plain === MANA.big)) {
      this.shut(titleOf(shout));
      return true;
    }
    const cost = phase === "final" ? 0 : Math.round((plain ?? MANA.least) * this.realm.cost);
    if (this.mana < cost) {
      this.dry(titleOf(shout), cost);
      return true;
    }
    const anim = new Forging(this.weapons, shout, this.anchor, this.muzzle, this.particles, this.sound);
    const entry = { shout, key, started: performance.now() };
    const mine = { anim, entry, answer: null as ForgeAnswer | null };
    this.forging = mine;
    this.hud.set({ busy: shout });
    this.arena.screen.show({ kind: "word", word: "Forging...", note: "" });
    void this.hooks.forge(shout, key, phase === "final", raw).then((answer) => {
      if (this.forging !== mine) return;
      if (typeof answer === "string") {
        anim.cancel();
        this.forging = null;
        this.hud.set({ busy: null });
        if (answer === "nonsense") return this.babble(titleOf(shout));
        this.sound.buzz();
        this.banner("Even this game says no", "Not that word", P.lip, "Try another attack.");
        return;
      }
      mine.answer = answer;
      anim.supply(answer.recipe, phase === "final" ? 1.7 : 1);
      this.arena.screen.show({
        kind: "word", word: answer.worldFirst ? "World first!" : CALLS[answer.recipe.atk], tone: answer.worldFirst ? P.lip : P.bulb,
        note: answer.recipe.tags.slice(0, 3).join(" + ").toUpperCase(),
      });
    });
    return true;
  }

  private repeat(shout: string, original: string, key: string): void {
    const word = wordMesh(shout.slice(0, 18), "#b9a7c4");
    word.root.scale.setScalar(0.5);
    this.weapons.add(word.root);
    this.returning = { word, key, t: 0, to: this.heroBase(new Vector3()), from: this.muzzle(new Vector3()) };
    this.hud.set({ busy: shout });
    this.boss.rig.play(this.boss.clips.catch);
    this.sound.whoosh();
    this.moves.stop();
    this.moves.brain.delay(2.4);
    this.hooks.onRepeat(shout, original);
  }

  private updateReturn(dt: number): void {
    const r = this.returning;
    if (!r) return;
    r.t += dt;
    const root = r.word.root;
    const hand = this.boss.hand(new Vector3());
    hand.lerp(this.bossAim(new Vector3()), 0.4).addScaledVector(this.facing(new Vector3()), 1.4);
    root.quaternion.copy(this.stage.camera.quaternion);
    if (r.t < 0.38) {
      const k = r.t / 0.38;
      root.position.lerpVectors(r.from, hand, k);
      root.position.y += Math.sin(k * Math.PI) * 1.4;
    } else if (r.t < 1.15) {
      if (r.t - dt < 0.38) {
        this.sound.buzz();
        this.say(pick(this.spec.seenIt), 1.6);
        this.banner("Every idea works once", "Heard it!", P.lip, "Now it comes back at you.");
        this.hud.set({ caught: r.key, escape: "dodge" });
        this.arena.screen.show({ kind: "word", word: "Heard it!", note: "Say something new", tone: P.lip });
        this.arena.crowd.cheer(0.5);
        r.word.setColor(P.lip);
        this.heroBase(r.to).setY(0.9);
        const boss = this.boss.root.position;
        this.marks.lane(1.9, 1.5, Math.max(4, this.gap + 2), 1.15).place(boss.x, boss.z, Math.atan2(r.to.x - boss.x, r.to.z - boss.z));
        this.sound.warn();
      }
      root.position.copy(hand);
      root.position.x += Math.sin(r.t * 60) * 0.06;
      root.scale.setScalar(0.5 + (r.t - 0.38) * 0.25);
    } else {
      const k = (r.t - 1.15) / 0.36;
      const { to } = r;
      root.position.lerpVectors(hand, to, k);
      root.rotateZ(k * 9);
      if (k >= 1) {
        const { at } = this.runner;
        if (Math.hypot(at.x - to.x, at.z - to.z) < 1.5 && at.y < 1.1) this.hurtHero(22, this.boss.root.position);
        this.particles.burst({ at: to, bit: "shard", count: 12, color: [P.lip, P.tooth], speed: 8, size: 0.4 });
        this.cam.shake(0.3);
        r.word.dispose();
        this.returning = null;
        this.hud.set({ busy: null, escape: null, caught: null });
      }
    }
  }

  /* ---------------- geometry helpers ---------------- */

  private heroBase = (out: Vector3): Vector3 => out.copy(this.runner.at);
  /** Flat unit vector from boss to hero. */
  private facing = (out: Vector3): Vector3 => {
    const { x, z } = this.boss.root.position;
    out.set(this.runner.at.x - x, 0, this.runner.at.z - z);
    return out.lengthSq() < 0.01 ? out.set(0, 0, 1) : out.normalize();
  };
  /** Meters between the two. */
  private get gap() {
    const { x, z } = this.boss.root.position;
    return Math.hypot(this.runner.at.x - x, this.runner.at.z - z);
  }
  private foot = (out: Vector3): Vector3 => out.copy(this.boss.root.position).setY(0);
  private overBoss = (): Vector3 => this.boss.root.position.clone().add(this.facing(new Vector3()).multiplyScalar(1.6)).setY(this.boss.height * 0.86);
  private bossAim = (out: Vector3): Vector3 => out.set(0, this.boss.aim, 0).add(this.boss.root.position);
  private muzzle = (out: Vector3): Vector3 => this.hero.muzzle.getWorldPosition(out);
  /** Beside the hero's right shoulder as the player sees it, so a big weapon never hides the boss. */
  private anchor = (out: Vector3): Vector3 => {
    const { yaw } = this.cam;
    const tall = this.stage.camera.aspect < 1;
    const side = tall ? 0.9 : 2.7, ahead = 0.5;
    this.heroBase(out);
    out.set(out.x + Math.sin(yaw) * ahead - Math.cos(yaw) * side, this.runner.at.y + (tall ? 2.7 : 2.1), out.z + Math.cos(yaw) * ahead + Math.sin(yaw) * side);
    if (this.grip < 0.01 || !this.act) return out;
    // Once it is forged it sits in the hands: over the right one before a throw, at the right side to shoot, so it never hides the boss.
    const size = this.act.weapon.root.scale.x, { rig } = this.hero;
    const hand = rig.get("handR").getWorldPosition(new Vector3());
    if (GRIP[this.pose] === 2) hand.lerp(rig.get("handL").getWorldPosition(new Vector3()), 0.5).addScaledVector(this.facing(new Vector3()), -0.3 * size).add(new Vector3(-Math.cos(yaw) * 0.5 * size, 0, Math.sin(yaw) * 0.5 * size));
    else hand.add(new Vector3(-Math.cos(yaw) * 0.2 * size, 0.16 + 0.36 * size, Math.sin(yaw) * 0.2 * size));
    return out.lerp(hand, this.grip);
  };

  /** 0 the word hangs in the air beside the hero, 1 the weapon is in the hands. */
  private grip = 0;

  private setPose(pose: HeroPose): void {
    this.pose = pose;
    this.poseTime = 0;
    if (pose !== "none") this.hero.rig.play(heroClips[pose]);
  }

  private world(boost: number, act: () => Act | null): ActWorld {
    const size = this.boss.root.scale.z;
    return {
      root: this.weapons, particles: this.particles, sound: this.sound, cam: this.cam, hold: this.anchor, heroBase: this.heroBase, heroOffset: this.heroOffset,
      heroPose: (p) => this.setPose(p), joint: (name) => this.hero.rig.get(name), camera: this.stage.camera, big: 1, veil: () => (this.arena.veil = 2), clear() {},
      pin: (seconds) => {
        this.frozen = Math.max(this.frozen, seconds);
        this.moves.brain.delay(seconds);
      },
      cinema: this.stage.cinema,
      impact: (seconds, flip) => this.impact(seconds, flip),
      flash: (amount) => (this.white = amount),
      rays: (amount) => (this.raysFor = amount),
      keepFrame: () => this.stage.keepFrame(),
      stageAt: (at, out) => void this.stage.onScreen(at, out),
      title: (kind, big, small, tone) => this.hud.set({ cut: { id: ++this.ids, kind, big, small, tone } }),
      shoot: (s) => this.cam.play(inside(s)),
      release: () => {
        this.cam.release();
        this.hud.set({ cut: null });
      },
      squash: (k) => this.boss.root.scale.set(1 + k * 0.35, 1 - k * 0.55, 1 + k * 0.35).multiplyScalar(size),
      double: (skin) => {
        const copy = cloneBody(this.hero.root) as Group;
        copy.traverse((o: Object3D) => {
          if (o instanceof Mesh && (o.material as Material).type === "MeshStandardMaterial") o.material = skin;
        });
        return copy;
      },
      bossAim: this.bossAim, foot: this.foot, facing: this.facing, boost,
      strike: (share, at, last) => {
        const a = act();
        if (a) this.strike(a, share, at, last);
      },
      guard: () => {
        const { recipe } = act()!;
        if (recipe.boost) {
          const { seconds, heals = 0, color } = BOOST[recipe.boost];
          // Bosses take longer than people, so boosts last longer too.
          this.boosts?.give(recipe, seconds * 1.5);
          if (recipe.boost === "fly") {
            const a = act()!;
            // Three dives, together worth a good word.
            this.handled.set(a.entry.key, { ...a, outcome: { ...a.outcome, amount: 330 } });
            this.hands.soar(a.entry.key, recipe);
          }
          if (recipe.boost === "blink") this.teleport();
          if (!heals) return;
          this.hud.set({ hp: Math.min(100, this.hud.get().hp + heals) });
          this.popups.add(`+${heals}`, this.anchor(new Vector3()), color, 0.6);
          return;
        }
        const s = statsFor(act()!.recipe);
        this.hud.set({ hp: Math.min(100, this.hud.get().hp + s.heal), shield: s.shield });
        this.popups.add(`+${s.heal}`, this.anchor(new Vector3()), "#7df0a8", 0.6);
      },
    };
  }

  /* ---------------- hitting ---------------- */

  private strike(act: Act, share: number, at: Vector3, last: boolean): void {
    const { recipe, outcome, entry, final } = act;
    // A domain or a stopped clock. What they do begins when the scene is over.
    if (!final && outcome.amount === 0) return;
    this.excite((Math.min(this.hud.get().bossHp, outcome.amount * share) / this.hud.get().bossHpMax) * 100 * HYPE.hurt * 1.6);
    const amount = Math.max(1, Math.round(outcome.amount * share));
    const power = MathUtils.clamp(outcome.amount / 260, 0.25, 1.6) * (share < 0.5 ? 0.45 : 1) * (final ? 1.5 : 1);
    const dull = outcome.verdict === "resist" || outcome.verdict === "stale";
    const tone = final ? P.lip : outcome.verdict === "weak" ? P.bulb : dull ? P.dull : P.tooth;

    entry.damage += amount;
    const hud = this.hud.get();
    if (!final) this.hud.set({ bossHp: Math.max(0, hud.bossHp - amount) });

    const toCam = new Vector3().subVectors(this.stage.camera.position, at).normalize();
    // The knockout number floats above the boss, so it never hides the fall.
    this.popups.add(String(amount), at.clone().add(new Vector3(Math.sin(++this.numbers * 2.4) * 1.9, final ? 2.6 : Math.cos(this.numbers * 2.4) * 1.3, 0)).addScaledVector(toCam, final ? 0 : 1), tone, final ? 0.8 : share < 0.4 ? 0.42 : 0.5 + power * 0.5);
    this.particles.impact(at.clone().addScaledVector(toCam, 1), 1.5 + power * 2.4, recipe.el === "none" ? tone : ELEMENT_COLOR[recipe.el]!);
    this.particles.burst({ at, bit: "star", count: Math.round(5 + power * 8), color: [tone, P.tooth], speed: 12 + power * 8, size: 0.45 + power * 0.2, gravity: 10, life: 0.5 });
    if (share > 0.4) this.particles.burst({ at, bit: "puff", count: Math.round(2 + power * 4), color: [P.tooth, P.dust], speed: 6 + power * 5, size: 0.5 + power * 0.4, gravity: 0, drag: 4, grow: 1.3, life: 0.45 });
    this.particles.element(recipe.el, at, Math.round(3 + power * 7), 0.8 + power * 0.35);
    if (recipe.parts.length && share > 0.4) this.particles.burst({ at, bit: "shard", count: 9, color: recipe.parts.map((p) => p.color), speed: 11, size: 0.32, gravity: 22, life: 1 });
    if (share > 0.4 || last) this.particles.ring(at, 2.2 + power * 2.4, tone, 0.32, this.stage.camera.quaternion);
    this.arena.pop(at.x, at.y, at.z + 1.5, ELEMENT_COLOR[recipe.el]!, 30 + power * 50);

    this.sound.hit(recipe.mat, 0.4 + power * 0.7);
    if (dull) this.sound.tink();
    for (const m of this.boss.skin) m.matter.uFlash.value = dull ? 0.35 : 0.9;
    this.cam.shake(dull ? 0.14 : 0.18 + power * 0.42);
    this.cam.kick(dull ? 0.5 : 1.5 + power * 4);
    this.freeze = Math.max(this.freeze, share < 0.12 ? 0 : dull ? 0.03 : share < 0.5 ? 0.025 : 0.05 + power * 0.07);
    this.arena.crowd.cheer(0.35 + power * 0.5);

    if (final && last) {
      this.impact(0.18, true);
      this.particles.explode(at, 5.5, ELEMENT_COLOR[recipe.el]!, 1);
      this.sound.boom();
      this.particles.confetti(this.overBoss());
      this.finishAct();
      this.outro = act;
      this.knockout(entry);
      return;
    }
    // Small hits do not stop an attack. A heavy one, or one in a weak spot, does.
    const staggers = !dull && (power > 1.3 || (outcome.verdict === "weak" && power > 0.95));
    if (staggers && this.moves.attacking) {
      this.moves.stop();
      this.moves.brain.delay(0.8);
    }
    if (!this.moves.attacking && this.moves.dazed <= 0) this.boss.rig.play(power > 0.75 && !dull ? this.boss.clips.bigHurt : this.boss.clips.hurt);
    const drinks = this.boosts?.drinks ?? 0;
    if (drinks && share > 0.2) this.hud.set({ hp: Math.min(100, this.hud.get().hp + Math.max(1, Math.round((amount * drinks) / 11))) });
    if (!last) return;
    if (power > 0.95 && !dull) this.impact(0.09);

    // Tell the player why it worked, or why it did not.
    const above = this.overBoss();
    if (outcome.verdict === "weak") {
      this.popups.add("Weak spot", above, P.bulb, 0.6, 1.3, 1);
      this.say((outcome.because && this.spec.weakLines[outcome.because]) || pick(this.spec.hurt));
      this.sound.cheer(0.9);
    } else if (outcome.verdict === "resist") {
      this.popups.add("Shrugged off", above, P.dull, 0.55, 1.3, 1);
      this.say((outcome.because && this.spec.resistLines[outcome.because]) || (this.tapes?.favorites.includes(entry.key) ? "I trained for THAT one!" : "Is that all?"));
    } else if (outcome.verdict === "stale") {
      this.popups.add("Seen it before", above, P.dull, 0.6, 1.3, 1);
      this.say("You already said that. Basically.");
    } else {
      if (outcome.variety >= 3) this.popups.add(`Fresh x${outcome.variety}`, above, P.teal, 0.66, 1.2, 1);
      if (Math.random() < 0.7) this.say(pick(this.spec.hurt));
    }
    if (!dull) this.afflict(recipe);
    this.arena.screen.show({ kind: "verdict", top: entry.name, big: String(entry.damage), tone });

    const after = this.hud.get();
    const left = after.bossHp / after.bossHpMax;
    this.moves.stage = left < 0.33 ? 2 : left < 0.66 ? 1 : 0;
    this.boss.damage(this.moves.stage);
    this.sound.intensity = 0.4 + (1 - left) * 0.5;
    if (after.bossHp <= 0 && this.hud.get().phase === "fight") this.lastWord("It can barely stand");
  }

  private afflict(recipe: Recipe): void {
    // The same reasons as in a match, as far as a giant can feel them.
    const after = afterOf(recipe);
    if (after?.dot) this.drip = { seconds: after.seconds, amount: after.dot * 9, beat: 0 };
    if (after?.feeds) {
      const back = Math.max(3, Math.round(after.feeds * 24));
      this.hud.set({ hp: Math.min(100, this.hud.get().hp + back) });
      this.popups.add(`+${back}`, this.anchor(new Vector3()), "#7df0a8", 0.6);
    }
    if (after?.stun && recipe.el === "none") {
      this.frozen = after.stun;
      this.moves.brain.delay(after.stun);
    }
    const paint = (color: string, amount: number) => {
      for (const m of this.boss.skin) {
        m.matter.uStatusColor.value.set(color);
        m.matter.uStatus.value = amount;
      }
    };
    if (recipe.el === "ice") {
      this.frozen = 1.4;
      paint("#a5ecff", 0.85);
      this.moves.brain.delay(1.5);
    } else if (recipe.el === "electric") {
      this.frozen = 0.7;
      paint("#ffe14a", 0.7);
      this.moves.brain.delay(0.9);
    } else if (recipe.el === "fire" || recipe.el === "poison") {
      this.burn = 2.4;
      paint(recipe.el === "fire" ? "#ff7a1f" : "#a6e22e", 0.55);
    } else if (recipe.el === "sticky") {
      this.frozen = 1;
      paint("#ffb52e", 0.6);
      this.moves.brain.delay(1.2);
    }
  }

  /** Fire and poison keep eating. */
  private drip = { seconds: 0, amount: 0, beat: 0 };
  private flip = false;
  private white = 0;
  private raysFor = 0;
  /** Counts damage numbers, so each lands beside the last one. */
  private numbers = 0;
  private impact(seconds: number, flip = false): void {
    this.flip = flip;
    this.impactFor = Math.max(this.impactFor, seconds);
    this.freeze = Math.max(this.freeze, seconds * 0.9);
  }

  private slowDown(rate: number, seconds: number): void {
    this.slowmo = rate;
    this.slowFor = seconds;
  }

  private hurtHero(amount: number, from: Vector3 | null): void {
    const { phase, shield } = this.hud.get();
    if (this.safe > 0 || phase !== "fight") return;
    // Mid-leap toward the boss: the hero is not standing where the blow lands.
    if (from && this.heroOffset.lengthSq() > 1.5) return;
    const over = this.heroBase(new Vector3()).setY(this.runner.at.y + 2.7);
    if (from && this.runner.untouchable) {
      const { sharp } = this.runner;
      this.popups.add(sharp ? "Perfect dodge" : "Dodged", over, sharp ? P.bulb : P.teal, sharp ? 0.56 : 0.4);
      this.safe = 0.3;
      if (!sharp) return;
      this.breath = Math.min(1, this.breath + 0.5);
      this.mana = Math.min(MANA.full, this.mana + MANA.skill);
      this.excite(HYPE.skill);
      this.hud.set({ edge: true });
      this.slowDown(0.35, 0.45);
      this.sound.ready();
      this.arena.crowd.cheer(0.7);
      return;
    }
    if (from && (this.parrying > 0 || this.boosts?.has("mirror"))) return this.riposte(amount);
    const fooled = from && this.boosts ? this.boosts.guess : null;
    if (fooled && fooled.copy >= 0) {
      this.popups.add("Wrong one", fooled.at.clone().setY(2.7), P.teal, 0.5);
      this.boosts!.pop(fooled.copy);
      this.safe = 0.4;
      return;
    }
    if (from && this.boosts?.has("ghost") && Math.random() < 0.6) {
      this.popups.add("Missed", over, P.teal, 0.5);
      this.safe = 0.5;
      return;
    }
    if (shield > 0) {
      this.hud.set({ shield: 0 });
      this.popups.add("Blocked", this.heroBase(new Vector3()).setY(2.7), P.tooth, 0.55);
      this.sound.heal();
      this.safe = 0.8;
      return;
    }
    const taken = Math.round(amount * (this.boosts?.takes ?? 1) * this.realm.takes);
    this.realm.crack(taken);
    if (from && this.boosts?.stings) this.sting(taken * 11 * this.boosts.stings);
    const hp = Math.max(0, this.hud.get().hp - taken);
    this.hud.set({ hp });
    this.popups.add(`-${taken}`, this.heroBase(new Vector3()).setY(this.runner.at.y + 2.5), P.lip, 0.5);
    this.hurtGlow = 0.75;
    this.safe = 1;
    this.runner.stun = 0.4;
    if (from) this.runner.knock(from, 11);
    this.sound.hurt();
    this.cam.shake(0.65);
    this.freeze = 0.08;
    this.hero.skin[0]!.matter.uFlash.value = 1;
    this.particles.burst({ at: this.heroBase(new Vector3()).setY(1.2), bit: "star", count: 10, color: [P.lip, P.bulb], speed: 8, size: 0.4 });
    this.hero.rig.play(heroClips.hurt);
    // A word half spoken when the blow lands comes out weak.
    const a = this.act;
    if (a && !a.step && this.omen) {
      this.calm();
      a.weapon.dispose();
      this.finishAct();
      this.setPose("none");
      this.sound.power("shatter");
      this.banner("They broke your", a.recipe.name, P.lip, "Nobody may hit you while it counts down.");
    } else if (a && !a.step && !a.final && a.outcome.amount > 0) {
      a.outcome.amount = Math.round(a.outcome.amount * 0.5);
      this.popups.add("Focus broken", this.anchor(new Vector3()), P.dull, 0.42);
    }
    if (hp > 0) return;
    this.lose();
  }

  /** Damage that was not a word: thorns and parries. It never decides a fight, the last word does that. */
  private sting(amount: number): void {
    const n = Math.round(amount);
    this.hud.set({ bossHp: Math.max(1, this.hud.get().bossHp - n) });
    this.popups.add(String(n), this.overBoss(), "#a6e22e", 0.6);
    for (const m of this.boss.skin) m.matter.uFlash.value = 0.8;
  }

  /** The blow of a giant, returned to the giant. It staggers, and that is the moment to speak. */
  private riposte(amount: number): void {
    this.boosts?.end("mirror");
    this.parrying = this.parryRest = 0;
    this.safe = 0.7;
    this.breath = Math.min(1, this.breath + 0.35);
    this.mana = Math.min(MANA.full, this.mana + MANA.skill);
    this.excite(HYPE.skill);
    const at = this.heroBase(new Vector3()).add(new Vector3(0, 1.3, 0)).addScaledVector(this.facing(new Vector3()), -0.6);
    this.popups.add("Parried", at.clone().setY(at.y + 1.5), P.tooth, 0.7);
    this.particles.impact(at, 2.2, P.tooth);
    this.particles.ring(at, 3.4, P.bulb, 0.35, this.stage.camera.quaternion);
    this.particles.burst({ at, bit: "star", count: 18, color: [P.tooth, P.bulb], speed: 15, size: 0.45, gravity: 8, life: 0.45 });
    this.hero.rig.play(heroClips.parry);
    this.sound.tink();
    this.sound.hit("metal", 1.2);
    this.cam.shake(0.4);
    this.freeze = 0.12;
    this.arena.crowd.cheer(1);
    this.sound.cheer(1);
    this.sting(amount * 11 * RIPOSTE);
    this.moves.stop();
    this.moves.brain.delay(1.6);
    this.boss.rig.play(this.boss.clips.bigHurt);
  }

  private finishAct(): void {
    this.act = null;
    this.hud.set({ busy: null });
  }

  /* ---------------- boss moves ---------------- */

  /** Spell out the escape for the first few attacks, then trust the player. */
  private coach(way: Escape): void {
    if (!way) return void this.hud.set({ escape: null });
    if (this.hud.get().bossIndex === 0 && this.coached++ < 6) this.hud.set({ escape: way });
  }

  /** What this boss throws: its own junk, or for the Champion, your own old weapons. */
  private ammo(): Group {
    const used = this.hud.get().used;
    if (this.spec.id === "champion" && used.length) {
      const w = buildWeapon(pick(used).recipe);
      w.fuse();
      w.root.scale.setScalar(2);
      const g = new Group();
      g.add(w.root);
      return g;
    }
    return this.desk.junk(this.spec.id);
  }

  /* ---------------- frame ---------------- */

  private frame(real: number): void {
    const { phase } = this.hud.get();
    this.time += real;
    if (this.duel) return this.duelFrame(this.duel, real);
    if (phase === "title" && this.stage.camera.aspect < 1 !== this.tall) this.poster(0.5);
    let dt = real;
    if (this.slowFor > 0) {
      this.slowFor -= real;
      dt *= this.slowmo;
    }
    // Drawing breath: time stretches while you find the words.
    const canSlow = phase === "fight" && this.thinking && !this.act && !this.forging && this.breath > 0.02;
    this.breath = MathUtils.clamp(this.breath + (canSlow ? -real / 3.6 : this.runner.busy ? 0 : real / 5), 0, 1);
    if (canSlow) dt *= 0.42;
    // Coarse steps, so the interface does not re-render on every frame.
    if (phase === "fight") this.mana = Math.min(MANA.full, this.mana + dt * MANA.rate);
    this.hud.set({ breath: Math.round(this.breath * 40) / 40, slow: canSlow, mana: Math.floor(this.mana), price: this.realm.cost });
    const fill = Math.round(filled(this.hype) * 100) / 100, ready = unlocked(this.hype), { hype } = this.hud.get();
    if (hype.fill !== fill || hype.ready !== ready || hype.used !== this.hype.used) this.hud.set({ hype: { fill, ready, used: this.hype.used, spent: this.hype.used >= HYPE.most } });
    this.standStill(phase === "fight" ? real : 0, phase === "fight");
    if (this.freeze > 0) {
      this.freeze -= real;
      dt = 0;
    }

    this.phaseTime += dt;
    this.updateHero(dt);
    if (phase === "fight" || phase === "final") {
      this.updateForge(dt);
      this.updateAct(dt);
      this.updateReturn(dt);
    }
    if (phase === "fight") this.updateFight(dt);
    if (this.outro?.step?.(dt)) this.endOutro();
    this.updateBoss(dt, real);
    this.updateFlow(real);
    this.realm.update(phase === "fight" ? dt : 0, this.hero.root.position, this.facing(new Vector3()), this.staged, (law) => {
      if (law.heals) this.hud.set({ hp: Math.min(100, this.hud.get().hp + law.heals) });
    });

    this.particles.update(dt, this.stage.camera.position, this.stage.camera.quaternion);
    const card = this.hud.get().phase === "recap", lost = this.hud.get().phase === "lost";
    const tall = this.stage.camera.aspect < 1;
    // In a fight the picture moves up a little, so the hero stands clear of the speech line.
    this.cam.slide(card && !tall ? 0.36 : 0, card && tall ? 0.42 : this.live || lost ? 0.13 : 0, dt);
    this.arena.screen.plain = this.stage.camera.aspect < 1;
    this.popups.update(dt || real * 0.2, this.stage.camera);
    this.marks.update(dt, this.time);
    if (this.spec.id === "soup" && this.hud.get().phase !== "title" && Math.random() < real * 7) {
      // Steam rises behind the pot lid, never in front of the face.
      const at = this.facing(new Vector3()).multiplyScalar(-1.5).add(this.boss.root.position).add(new Vector3((Math.random() - 0.5) * 2.4, 5.6, (Math.random() - 0.5) * 0.8));
      this.particles.burst({ at, bit: "puff", count: 1, color: [P.tooth, "#c3b6e6"], speed: 0.7, size: 0.3, gravity: -2.6, drag: 1.2, grow: 1.8, life: 1.3 });
    }
    this.arena.stand(0, this.boss.root.position, this.boss.height, 1.05);
    this.arena.stand(1, this.hero.root.position, 1.9, 0.4);
    if (!this.stopped) this.stoodAt = this.time;
    this.arena.update(this.stopped ? 0 : real * (canSlow ? 0.4 : 1), this.stoodAt);
    this.cam.bulk = this.live ? (this.boosts?.size ?? 1) : 1;
    if (phase === "fight" || phase === "final" || phase === "lost") this.cam.follow(this.runner.at, this.boss.root.position, this.boss.height, 9, real);
    this.arena.center(this.runner.at, this.boss.root.position);
    this.arena.carry(this.hero.root.position, this.stage.camera.position, this.live, real);
    this.cam.update(real, this.time);
    this.finish(real, canSlow);
    this.arena.resize(this.stage.camera.aspect);
    this.arena.reflect(this.stage.renderer, this.stage.scene, this.stage.camera, this.stage.pace);
    this.stage.render(real, this.time);
  }

  /** A match: two people, no slow motion while thinking, because the other one does not wait. */
  private duelFrame(duel: Duel, real: number): void {
    let dt = real;
    if (this.slowFor > 0) {
      this.slowFor -= real;
      dt *= this.slowmo;
    }
    if (this.freeze > 0) {
      this.freeze -= real;
      dt = 0;
    }
    this.breath = MathUtils.clamp(this.breath + (this.runner.busy ? 0 : real / 5), 0, 1);
    this.hud.set({ breath: Math.round(this.breath * 40) / 40, slow: false, shield: duel.me.shield });
    this.replay(dt);
    duel.me.loudness = this.loudness * 0.9;
    duel.update(dt, real, this.time, this.cam.yaw);
    const { phase } = this.hud.get(), { camera } = this.stage;
    const mouth = this.lips(real, 150);
    if (phase === "interview") {
      duel.speak(mouth, real);
      if (Math.random() < real * 0.35) this.flashbulbs();
    }
    this.particles.update(dt, camera.position, camera.quaternion);
    const card = phase === "recap", tall = camera.aspect < 1;
    this.cam.slide(card && !tall ? 0.36 : 0, card && tall ? 0.42 : this.live ? 0.2 : 0, dt);
    this.arena.screen.plain = tall;
    this.popups.update(dt || real * 0.2, camera);
    this.marks.update(dt, this.time);
    const [a, b] = [duel.me.runner.at, duel.rival.boosts.middle];
    this.arena.stand(0, duel.rival.hero.root.position, 1.9, 0.4);
    this.arena.stand(1, this.hero.root.position, 1.9, 0.4);
    if (!duel.still) this.stoodAt = this.time;
    this.arena.update(duel.still ? 0 : real, this.stoodAt);
    // With doubles of my own the lens holds the middle of them, so none stands in front of it.
    const doubles = duel.me.boosts.has("clones");
    this.cam.wide = doubles ? 2.6 : 0;
    this.cam.bulk = duel.me.boosts.size;
    if (this.live || phase === "intro") this.cam.follow((doubles ? duel.me.boosts.middle.clone().setY(a.y) : a.clone()).addScaledVector(duel.me.offset, 0.55), b, 1.9, 9, real);
    this.arena.center(a, b);
    this.arena.carry(this.hero.root.position, camera.position, this.live, real);
    this.cam.update(real, this.time);
    this.finish(real, false);
    this.arena.resize(camera.aspect);
    this.arena.reflect(this.stage.renderer, this.stage.scene, camera, this.stage.pace);
    this.stage.render(real, this.time);
  }

  private linesNow = 0;
  private spot = new Vector2();
  private finish(real: number, slow: boolean): void {
    this.impactFor = Math.max(0, this.impactFor - real);
    const { cinema } = this.stage;
    // Two drawings: the negative first, then the positive. Each stays for about a twelfth of a second.
    const negative = this.flip && this.impactFor > 0.075;
    cinema.ink(this.impactFor > 0 ? 1 : 0, negative ? "#07030f" : "#ffffff", negative ? "#ffffff" : "#07030f");
    this.stage.onScreen(this.duel ? this.duel.focus(new Vector3()) : this.bossAim(new Vector3()), this.spot);
    cinema.focus(this.spot.x / this.stage.camera.aspect + 0.5, this.spot.y + 0.5);
    this.white *= Math.exp(-real * 13);
    cinema.flash = this.white < 0.02 ? 0 : this.white;
    this.linesNow = MathUtils.damp(this.linesNow, this.impactFor > 0 ? 1 : this.raysFor || (slow ? 0.35 : 0), 14, real);
    cinema.rays(this.linesNow < 0.03 ? 0 : this.linesNow * 0.85);
    this.raysFor = 0;
    this.hurtGlow = Math.max(0, this.hurtGlow - real * 1.6);
    this.stage.hurt = this.hurtGlow;
    for (const m of this.boss.skin) m.matter.uFlash.value *= Math.exp(-real * 16);
    this.hero.skin[0]!.matter.uFlash.value *= Math.exp(-real * 12);
    if (this.frozen > 0) this.frozen -= real;
    if (this.burn > 0) {
      this.burn -= real;
      if (Math.random() < real * 14) this.particles.element(this.boss.skin[0]!.matter.uStatusColor.value.r > 0.8 ? "fire" : "poison", this.foot(new Vector3()).add(new Vector3((Math.random() - 0.5) * 2.4, 1 + Math.random() * 3.4, (Math.random() - 0.5) * 2)), 1, 0.6);
    }
    if (this.fed > 0) {
      this.fed -= real;
      if (Math.random() < real * 24) this.particles.element("light", this.foot(new Vector3()).add(new Vector3((Math.random() - 0.5) * 2.6, 0.4 + Math.random() * 5, (Math.random() - 0.5) * 2.6)), 1, 0.6);
    }
    if (this.frozen <= 0 && this.burn <= 0 && this.fed <= 0) for (const m of this.boss.skin) m.matter.uStatus.value *= Math.exp(-real * 6);
  }

  /** True while a power plays its scene. Nobody else moves then. */
  private get staged(): boolean {
    return this.act?.step != null && this.act.recipe.atk === "power";
  }

  private updateFight(dt: number): void {
    const hud = this.hud.get();
    if (hud.shield > 0) this.hud.set({ shield: Math.max(0, hud.shield - dt) });
    if (this.drip.seconds > 0) {
      this.drip.seconds -= dt;
      this.burn = Math.max(this.burn, 0.1);
      if ((this.drip.beat += dt) >= 1) {
        this.drip.beat = 0;
        this.sting(this.drip.amount);
      }
    }
    if (hud.timeLeft !== null && !this.stopped) {
      this.clock -= dt;
      this.hud.set({ timeLeft: Math.max(0, Math.ceil(this.clock)) });
      if (this.clock <= 0) {
        this.hud.set({ timeLeft: null });
        this.enrage(2);
        this.say("ENOUGH! Now I am ANGRY!", 2);
        this.banner("Out of time", "Boss is furious", P.lip, "Faster and stronger until one of you falls.");
      }
    }
    // The world a power opens belongs to the player: nobody walks around in it.
    const held = this.frozen > 0 || this.stopped > 0 || this.returning !== null || this.staged;
    if (!held) this.moves.update(this.lagging * dt, false);
    if (!this.moves.attacking && !held && this.talkFor <= 0 && Math.random() < dt * 0.06) this.say(pick(this.spec.taunts));
  }

  /** In slow motion the boss moves at half speed. */
  private get lagging(): number {
    return (this.boosts?.has("slow") ? 0.5 : 1) * this.realm.drag;
  }

  /** Stronger and faster for the rest of this fight. */
  private enrage(steps: number): void {
    this.moves.anger = Math.min(4, this.moves.anger + steps);
    this.hud.set({ anger: this.moves.anger });
  }

  private updateHero(dt: number): void {
    const { phase } = this.hud.get();
    const f = this.facing(new Vector3());
    this.safe = Math.max(0, this.safe - dt);
    // Drawing out a heavy word slows the feet.
    this.parrying = Math.max(0, this.parrying - dt);
    this.parryRest = Math.max(0, this.parryRest - dt);
    const slow = (this.omen ? 0.5 : this.act && !this.act.step ? 0.72 : 1) * (this.parryRest > 0 && !this.parrying ? 0.5 : 1) * (this.boosts?.run ?? 1);
    const busy = this.act !== null || (this.pose !== "none" && this.poseTime < 0.5) || this.squared > 0 || this.hero.wield === "gun";
    this.replay(dt);
    this.runner.floor = phase === "fight" ? this.arena.cover.floor(this.runner.at) : 0;
    if (this.runner.update(dt, this.cam.yaw, this.cam.locked ? Math.atan2(-f.x, -f.z) : this.cam.yaw, this.live && !LEAPS.has(this.pose) && !this.staged, slow, busy)) this.puff(5);
    this.hero.look = phase === "title" ? null : this.boss.root.position.clone().setY(this.boss.root.position.y + this.boss.height * 0.8);
    this.boss.look = this.live || phase === "intro" ? this.hero.root.position : null;
    if (phase === "fight") this.arena.cover.block(this.runner.at, 0.45);
    this.poseTime += dt;
    this.grip = MathUtils.damp(this.grip, GRIP[this.pose] ? 1 : 0, 13, dt);
    const root = this.hero.root;
    if (phase === "title") {
      root.position.set(this.stage.camera.aspect < 1 ? 0 : 0.66, 0, this.stage.camera.aspect < 1 ? 3.6 : 5);
      root.rotation.set(0, this.closet ? this.spin : this.stage.camera.aspect < 1 ? 0.1 : -0.42, 0);
    } else {
      root.rotation.x = 0;
      this.runner.pose(this.heroOffset);
    }
    root.scale.setScalar(phase === "title" ? 1.15 : 1.12 * (this.boosts?.size ?? 1));
    root.visible = phase !== "interview";
    const shouting = this.forging ? 1 : this.act ? 0.75 : this.returning && this.returning.t < 0.4 ? 1 : 0;
    const sing = phase === "title" && !this.loudness ? 0.35 + 0.35 * Math.sin(this.time * 2.1) : 0;
    this.hero.mouth = Math.max(shouting, this.loudness * 0.9, sing);
    root.visible = root.visible && !(this.safe > 0.35 && this.safe < 0.95 && Math.floor(this.time * 14) % 2 === 0 && phase === "fight");
    this.hero.update(dt, this.time);
    this.boosts?.focus.copy(this.bossAim(new Vector3()));
    this.boosts?.update(phase === "fight" || phase === "final" ? dt : 0, this.time);
    this.act?.weapon.carry?.(this.hero.rig, this.bossAim(new Vector3()));
    this.hands.update(dt, this.time);
  }

  private updateForge(dt: number): void {
    const f = this.forging;
    if (!f) {
      if (this.queued && !this.act && !this.returning) {
        const next = this.queued;
        this.queued = null;
        this.shout(next);
      }
      return;
    }
    const weapon = f.anim.update(Math.max(dt, 0.004), new Quaternion().copy(this.stage.camera.quaternion));
    if (!weapon || !f.answer) return;
    const { recipe, inventor, worldFirst, source } = f.answer;
    const final = this.hud.get().phase === "final";
    const history = this.hud.get().used;
    const guarded = this.tapes?.favorites.includes(f.entry.key) ?? false, hot = hotIn(f.entry.key, this.hot, this.usedKeys) !== null;
    const outcome = resolveHit(recipe, this.spec, history, { hot, guarded });
    const attack = outcome.side === "foe";
    if (final && attack) outcome.amount = Math.max(outcome.amount * 3, 999);
    outcome.amount = Math.round(outcome.amount * (this.boosts?.deals ?? 1) * this.realm.deals * (this.hud.get().edge ? EDGE : 1));
    if (attack) this.hud.set({ edge: false });
    const big = isBig(recipe) && attack && !final;
    if (big && !unlocked(this.hype)) {
      // Nobody knew how big this idea is.
      weapon.dispose();
      this.forging = null;
      this.hud.set({ busy: null });
      return this.shut(recipe.name);
    }
    if (big) this.hype = spendHype(this.hype);
    if (outcome.variety > 2 && attack) this.excite(HYPE.varied);
    if (!final) {
      const cost = Math.round(manaCost(recipe) * this.realm.cost);
      // Nobody knew what a new idea would cost. It takes what is there, and is worth as much.
      if (this.mana < cost) outcome.amount = Math.round(outcome.amount * Math.max(0.4, this.mana / cost));
      this.mana = Math.max(0, this.mana - cost);
    }
    if (this.moves.dazed > 0) outcome.amount = Math.round(outcome.amount * 1.5);
    const entry: UsedEntry = {
      key: f.entry.key, name: recipe.name, recipe, damage: 0, inventor, worldFirst, bossId: this.spec.id, final: final && attack,
      forgeMs: Math.round(performance.now() - f.entry.started), source,
    };
    const stats = statsFor(recipe);
    const item = attack && !final ? itemOf(recipe, outcome.amount) : null;
    if (item) {
      this.handled.set(entry.key, { entry, recipe, weapon, windup: 0, time: 0, step: null, outcome, final: false });
      this.forging = null;
      this.hands.drop(entry.key, recipe, item, weapon, outcome.amount);
      this.hud.set({ used: [...history, entry], busy: null });
      this.hooks.onUsed(entry);
      this.banner("Pick it up", recipe.name, worldFirst ? P.lip : P.bulb, recipe.line, true);
      return;
    }
    this.act = { entry, recipe, weapon, windup: final ? 0.75 : big ? COUNTDOWN_MS / 1000 : attack ? stats.windup : 0.45, time: 0, step: null, outcome, final: final && attack };
    this.forging = null;
    if (big) {
      this.setPose("invoke");
      this.omen = new Omen({ root: this.weapons, particles: this.particles, sound: this.sound }, () => this.heroBase(new Vector3()), recipe.el === "none" ? P.amber : ELEMENT_COLOR[recipe.el]!);
    } else if (attack && recipe.atk !== "power") this.setPose(readyOf(recipe));
    this.hud.set({ used: [...history, entry] });
    this.hooks.onUsed(entry);
    if (outcome.side === "boost") this.banner("You power up", recipe.name, P.teal, BOOST[recipe.boost!].tells, true);
    else if (!attack) this.banner(outcome.side === "gift" ? "That is no weapon" : "That only hurts you", recipe.name, outcome.side === "gift" ? P.teal : P.lip, outcome.side === "gift" ? `${this.spec.name} loves it.` : "Choose words that hit.");
    else if (worldFirst) {
      this.banner("Never spoken before, by anyone", recipe.name, P.lip, recipe.line, true);
      this.sound.worldFirst();
      this.sound.cheer(1);
      this.particles.confetti(this.anchor(new Vector3()), 40);
    } else if (hot) this.banner("Hot word, hits harder", recipe.name, P.bulb, recipe.line, true);
    else this.banner(source === "word" ? "Straight from the mouth" : inventor ? `Invented by ${inventor}` : recipe.move ? "You say" : "Off the shelf", recipe.name, P.bulb, recipe.line, true);
    if (final && attack) {
      const f3 = this.facing(new Vector3());
      this.slowDown(0.5, 0.8);
      this.shot({ from: this.stage.camera.position.clone(), to: new Vector3(f3.x * 11 - f3.z * 5, 1.6, f3.z * 11 + f3.x * 5), look: new Vector3(f3.x * 5, 3, f3.z * 5), lookTo: new Vector3(0, 3.2, 0), fov: 44, fovTo: 52, time: 0.9, hold: false }, true);
    }
  }

  /** The name, the gray, and then nobody moves but the hero. It hurts nobody. */
  private stopTime(a: Act): (dt: number) => boolean {
    let t = 0;
    a.weapon.root.visible = false;
    this.setPose("call");
    this.hud.set({ cut: { id: ++this.ids, kind: "call", big: a.recipe.name, small: "", tone: "#d8f0ff" } });
    this.sound.power("domain");
    this.impact(0.12, true);
    for (const [size, life] of [[6, 0.5], [14, 0.7], [26, 0.9]] as const) this.particles.ring(this.heroBase(new Vector3()).setY(1.2), size, "#d8f0ff", life, this.stage.camera.quaternion);
    return (dt) => {
      this.stage.cinema.still = Math.min(1, (t += dt) * 1.6);
      if (t < 0.9) return false;
      this.hud.set({ cut: null });
      this.stopped = STOP_MS / 1000;
      this.sound.power("freeze");
      this.sound.silence(this.stopped);
      this.moves.brain.delay(this.stopped);
      return true;
    };
  }
  private standStill(dt: number, on: boolean): void {
    if (!this.stopped) return;
    this.stopped = on ? Math.max(0, this.stopped - dt) : 0;
    this.stage.cinema.still = Math.min(1, this.stopped * 3);
    const left = Math.ceil(this.stopped);
    if (this.stopped) {
      if (this.hud.get().stopped?.left !== left) {
        this.hud.set({ stopped: { mine: true, left } });
        this.sound.tink();
      }
      return;
    }
    this.hud.set({ stopped: null });
    this.white = 0.4;
    this.sound.power("shatter");
    this.cam.shake(0.3);
  }

  private calm(): void {
    this.omen?.end();
    this.omen = null;
    this.hud.set({ charge: null });
  }

  private updateAct(dt: number): void {
    const a = this.act;
    if (!a) return;
    a.time += dt;
    if (!a.step) {
      // Charging up. Heavy ideas shake and strain, which is also your window to regret them.
      if (!a.weapon.carry) {
        this.anchor(a.weapon.root.position);
        const k = Math.min(1, a.time / a.windup);
        const strain = (a.recipe.wt - 1) * 0.02 * k;
        a.weapon.root.position.x += (Math.random() - 0.5) * strain * 2;
        a.weapon.root.position.y += (Math.random() - 0.5) * strain * 2 + Math.sin(k * Math.PI) * 0.15;
        a.weapon.root.rotation.y += dt * (1 + k * 4);
      }
      a.weapon.root.visible = !(this.omen && a.recipe.atk === "power" && a.time < a.windup);
      if (!this.omen && Math.random() < dt * 18) simmer(this.particles, a.recipe, a.weapon.root.position);
      if (this.omen) {
        const left = a.windup - a.time, { charge } = this.hud.get(), count = Math.max(0, Math.ceil(left));
        this.omen.update(dt, left, this.stage.camera.quaternion);
        if (this.pose === "invoke" && this.poseTime > 2.1) this.setPose("invoke");
        if (charge?.left !== count) this.hud.set({ charge: { id: a.entry.key, name: a.recipe.name, mine: true, left: count, strain: 0, clash: false } });
        if (a.time >= a.windup) this.calm();
      }
      if (a.time >= a.windup && !a.final && reasonOf(a.recipe) === "halt") a.step = this.stopTime(a);
      else if (a.time >= a.windup) a.step = a.outcome.side === "foe" || a.outcome.side === "boost" ? performAttack(this.world(a.final ? 1.7 : 1, () => a), a.weapon, a.recipe) : this.backfire(a);
      return;
    }
    const recoil = statsFor(a.recipe).recoil;
    if (a.step(dt)) {
      a.weapon.dispose();
      if (this.act === a) {
        if (recoil && !a.final && a.outcome.side === "foe") {
          this.popups.add("My own weapon", this.anchor(new Vector3()), P.lip, 0.45);
          this.safe = 0;
          this.hurtHero(recoil, null);
        }
        if (!this.best || a.entry.damage > this.best.damage) this.best = a.entry;
        if (!a.final && this.hud.get().phase === "fight") this.realm.open(a.recipe);
        this.finishAct();
      }
      this.setPose("none");
      this.heroOffset.set(0, 0, 0);
    }
  }

  /** A word that was no attack floats to the boss as a snack, or turns around and lands on you. */
  private backfire(a: Act): (dt: number) => boolean {
    const { side, feeds, stings } = a.outcome;
    const { root } = a.weapon;
    const from = root.position.clone();
    const size = root.scale.x;
    let t = 0;
    this.hero.rig.play(heroClips.hurt);
    this.sound.buzz();
    if (side === "gift") this.moves.brain.delay(1.4);
    return (dt) => {
      t += dt;
      const k = Math.min(1, t / 0.7);
      const to = side === "gift" ? this.boss.hand(new Vector3()) : this.heroBase(new Vector3()).setY(1.3 + this.runner.at.y);
      root.position.lerpVectors(from, to, k * k);
      root.position.y += Math.sin(k * Math.PI) * (side === "gift" ? 1.6 : 2.6);
      root.rotation.y += dt * 8;
      root.scale.setScalar(size * (1 - k * 0.45));
      if (k < 1) return false;
      if (side === "gift") {
        const hud = this.hud.get();
        const back = hud.phase === "final";
        const hp = Math.min(hud.bossHpMax, Math.max(hud.bossHp, back ? hud.bossHpMax * 0.22 : 0) + feeds);
        this.hud.set({ bossHp: hp });
        this.enrage(1);
        this.fed = 2.2;
        for (const m of this.boss.skin) {
          m.matter.uStatusColor.value.set("#ffd98a");
          m.matter.uStatus.value = 0.6;
        }
        this.popups.add(`+${feeds}`, this.overBoss(), P.teal, 0.7);
        this.sound.heal();
        this.sound.gasp();
        this.particles.element("light", this.bossAim(new Vector3()), 16, 1.2);
        this.particles.ring(this.foot(new Vector3()).setY(0.06), 7, P.bulb, 0.6);
        this.say(pick(this.spec.gifts), 1.8);
        this.moves.stage = hp / hud.bossHpMax < 0.33 ? 2 : hp / hud.bossHpMax < 0.66 ? 1 : 0;
        if (back) this.rise();
        else if (!this.moves.attacking) this.boss.rig.play(this.boss.clips.taunt);
      } else {
        this.safe = 0;
        this.popups.add("Backfired", this.heroBase(new Vector3()).setY(3), P.lip, 0.55, 1.3, 1);
        this.particles.element(a.recipe.el, this.heroBase(new Vector3()).setY(1.2), 8, 0.8);
        if (this.hud.get().phase === "final") this.rise();
        this.hurtHero(stings, null);
      }
      return true;
    };
  }

  /** A wasted final word gives the boss its feet back. */
  private rise(): void {
    const { bossHp, bossHpMax } = this.hud.get();
    this.hud.set({ bossHp: Math.max(bossHp, Math.round(bossHpMax * 0.22)) });
    this.setPhase("fight");
    this.boss.rig.play(this.boss.clips.taunt);
    this.moves.brain.delay(1.6);
    this.banner("That was not it", "Back on its feet", P.lip, "Finish it with something that hurts.");
    this.sound.boom();
    this.cam.shake(0.6);
  }

  private samples = new Uint8Array(64);
  private updateBoss(dt: number, real: number): void {
    const { phase } = this.hud.get();
    this.boss.talk = this.lips(real, this.spec.id === "soup" ? 92 : this.spec.id === "champion" ? 175 : 128);
    if (phase === "final" && Math.random() < real * 7) this.particles.burst({ at: this.foot(new Vector3()).add(new Vector3(Math.sin(this.time * 4) * 1.3, this.boss.height * 0.8, Math.cos(this.time * 4) * 1.3)), bit: "star", count: 1, color: P.bulb, speed: 0.6, size: 0.6, gravity: 0, life: 0.7 });
    this.boss.update(this.stopped ? 0 : this.frozen > 0 && phase === "fight" ? dt * 0.06 : dt * this.lagging * (this.moves?.attacking ? this.moves.tempo : 1), this.time);
  }

  /** How far a talking mouth is open: from the real voice, or mumbled at this pitch. */
  private lips(real: number, pitch: number): number {
    this.talkFor = Math.max(0, this.talkFor - real);
    let mouth = 0;
    if (this.talkFor > 0) {
      if (this.realVoice) {
        this.realVoice.getByteTimeDomainData(this.samples);
        let peak = 0;
        for (const s of this.samples) peak = Math.max(peak, Math.abs(s - 128));
        mouth = Math.min(1, peak / 46);
      } else {
        mouth = 0.35 + 0.65 * Math.abs(Math.sin(this.time * 17) * Math.sin(this.time * 7.3));
        this.mumble -= real;
        if (this.mumble <= 0) {
          this.mumble = 0.1 + Math.random() * 0.05;
          this.sound.mumble(pitch);
        }
      }
    }
    return mouth;
  }

  private updateFlow(real: number): void {
    const { phase } = this.hud.get();
    if (phase === "intro") {
      if (this.phaseTime > 0.5 && this.phaseTime - real <= 0.5) {
        this.cam.shake(0.9);
        this.sound.boom();
        this.particles.ring(new Vector3(0, 0.06, 0), 8, P.tooth, 0.6);
        this.particles.burst({ at: new Vector3(0, 0.3, 0), bit: "puff", count: 22, color: [P.tooth, P.floorDark], speed: 12, size: 1, gravity: 0, drag: 3.2, grow: 1.5, life: 0.8 });
        this.sound.cheer(1.2);
        this.arena.crowd.cheer(1);
      }
      if (this.phaseTime > 1.05 && this.phaseTime - real <= 1.05) {
        this.say(this.remark ?? this.spec.intro, 1.7);
        const h = this.boss.height;
        this.cam.play({ from: new Vector3(2.4, h * 0.45, h * 1.5), to: new Vector3(1.6, h * 0.52, h * 1.66), look: new Vector3(0, h * 0.76, 0), fov: 44, time: 1.9, hold: true });
      }
      if (this.phaseTime > 2.95) {
        this.cam.release();
        this.setPhase("fight");
        this.sound.bell();
        if (this.hud.get().bossIndex === 0) this.banner("Your mouth is the weapon", "Say any attack", P.bulb, "A fireball. Killer bees. A flying kick. Each works only once.");
        else this.banner("Old ideas stay used", "New ideas only", P.bulb);
      }
    }
    // After the banner of the bell, so both can be read.
    if (phase === "fight" && this.tapes && !this.told && this.phaseTime > 2.1) {
      this.told = true;
      this.say(tapesLine(this.tapes), 2.8);
    }
    if (phase === "ko" && this.phaseTime > 2.2) this.recap();
    if (phase === "interview" && Math.random() < real * 0.35) this.flashbulbs();
    if (phase === "recap" && Math.random() < real * 0.5) this.particles.confetti(new Vector3((Math.random() - 0.5) * 12, 10, 3), 14);
  }

  /** Ask the crowd for help: fresh ideas nobody has used this run. */
  hints(count = 3): string[] {
    if (this.duel) return this.duel.hints(Math.min(2, count));
    // Nor anything this boss has trained for.
    const used = [...this.usedKeys, ...(this.tapes?.favorites ?? [])], big = this.hud.get().phase === "final" || unlocked(this.hype);
    const fresh = (list: readonly string[], n: number) => list.filter((h) => !findRepeat(ideaKey(h), used) && (big || costOf(h) !== MANA.big)).slice(0, n);
    return this.hud.get().phase === "final" ? fresh(this.spec.hints, count) : [...fresh(this.spec.hints, count - 1), ...fresh(BOOST_WORDS, 1)];
  }

  get frameMs() {
    return this.stage.frameMs;
  }
}
