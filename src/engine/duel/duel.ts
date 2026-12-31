import { Group, MathUtils, Mesh, type Material, type Object3D, Vector3 } from "three";
import { clone as cloneBody } from "three/addons/utils/SkeletonUtils.js";
import { BOOST, BOOST_WORDS, boostRecipe } from "../../../shared/boosts";
import { isQuiet, FULL, LAST_WORD_MS, READY_MS, RIPOSTE } from "../../../shared/duel";
import { halted, standsStill } from "../../../shared/halt";
import { CALM, filled, HYPE, unlocked, type Hype } from "../../../shared/hype";
import { cleanShout, findRepeat, ideaKey, titleOf } from "../../../shared/idea";
import { itemOf } from "../../../shared/items";
import { BREAK, costOf, MANA, manaNow } from "../../../shared/mana";
import { statsFor } from "../../../shared/power";
import { soundsLikePower } from "../../../shared/scene";
import { afterOf, bite, comboOf, has, openings, reasonOf, type Reason } from "../../../shared/reasons";
import { find } from "../found";
import { isDomain, knuckles, LAWS, rateIn, REALM, stands, type Realm } from "../../../shared/realm";
import type { Recipe } from "../../../shared/recipe";
import { senseOf } from "../../../shared/sense";
import { lead, mostPushes, STRUGGLE } from "../../../shared/struggle";
import { freeOutfit } from "../outfit";
import { heroClips, type Hero } from "../actors/hero";
import { EDGE, Runner } from "../actors/runner";
import { sightOf } from "../aim";
import { inside } from "../camera";
import { Turf, type Ground } from "../fx/turf";
import { ELEMENT_COLOR, P } from "../gfx/palette";
import type { DuelHud, Fever } from "../state";
import { performAttack, type ActWorld } from "../weapons/attacks";
import { inZone, playLive, type Field, type Zone } from "../weapons/live";
import { playOf, PLAYS } from "../weapons/moves/plays";
import { glow } from "../weapons/moves/props";
import { Omen } from "../weapons/omen";
import { SIZE } from "../world/size";
import { Bot, IDEAS } from "./bot";
import { leadOf, savedLevel } from "./level";
import { Brawl } from "./brawl";
import { Fighter, HELD, type Act } from "./fighter";
import { Ring, RING } from "./ring";
import { Clash } from "./struggle";
import { AUTO, sampleOf, Track, type Aim } from "./track";
import type { Studio } from "./studio";
import type { Line, Reply, Score, Word } from "./types";
import { Witness } from "./witness";

const AIM = 1.15;
/** Meters behind the rival where a teleport ends. */
const BEHIND = 1.9;
/** Seconds an attack looks ahead. Running in a straight line is no dodge: turn, roll or jump. */
const LEAD = 0.22;
/** A hit that nothing follows is told to the server after this many seconds. */
const TELL = 0.35;
/** Seconds before a blow lands in which it glints. The moment to parry or to roll. */
const GLINT = 0.24;
/** A break in the very last moment needs this many seconds to arrive before the attack goes off. */
const GRACE = 0.25;
/** The same number for the same word in both browsers. */
const dice = (id: string, sides: number) => [...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % sides;
const fromLens = (s: Studio, x: number, z: number) => Math.hypot(s.stage.camera.position.x - x, s.stage.camera.position.z - z);

/**
 * One match between two people, played by both browsers at once. The server says who said what and how healthy
 * everybody is. Each browser moves its own fighter and judges what hits that fighter, because that is where a dodge
 * happens. The other fighter is a picture of what the other browser reports.
 */
export class Duel {
  readonly me: Fighter;
  readonly rival: Fighter;
  readonly track = new Track();
  private readonly bot: Bot | null;
  private readonly ring: Ring;
  private readonly brawl: Brawl;
  /** Where I point. */
  private readonly mine: Aim = { at: new Vector3(), on: AUTO };
  private known = new Map<string, Word>();
  private order: string[] = [];
  private readonly startingKeys: Set<string>;
  private time = 0;
  private facing = new Vector3();
  private ailments: Reason[] = [];
  private sent = 0;
  private live = false;
  private ending: "no" | "waiting" | "fallen" = "no";
  private endedFor = 0;
  /** Health lost here that the server has not confirmed yet. */
  private pending = 0;
  private faces: { rival: string | null } = { rival: null };
  private coached = 0;
  /** The next word of the player, said while the last one was still busy. */
  private waiting: string | null = null;
  /** The domain that stands. */
  private readonly turf: Turf;
  /** Two big ones pushing against each other, and how hard this browser has pushed for each fighter. */
  private clash: { at: number; view: Clash; mine: number; bot: number; count: number; sent: number } | null = null;
  /** Boosts the server knows of, so one that was stolen shows up on the thief. */
  private seen = new Map<string, number>();
  private doused = 0;
  private litter: Act[] = [];
  /** What I saw land on the other player. Nobody needs one against the bot. */
  private readonly witness: Witness | null;
  /** The countdowns that are on right now. */
  private omens = new Map<Fighter, { id: string; omen: Omen }>();
  /** Attacks on their way back to whoever sent them. */
  private returns: { step(dt: number): boolean; cancel?(): void }[] = [];
  private timers?: Set<ReturnType<typeof setTimeout>>;
  private disposed = false;

  constructor(private s: Studio, private line: Line, private score: Score, hero: Hero, runner: Runner, other: Hero, private ids: () => number) {
    const { players, seat, bot } = score;
    this.startingKeys = new Set(score.usedKeys);
    this.me = new Fighter(seat, players[seat]!.nickname, hero, runner, s, () => this.badges());
    this.rival = new Fighter(1 - seat, players[1 - seat]!.nickname, other, new Runner(other), s, () => this.badges());
    hero.rival = false;
    other.rival = true;
    this.bot = bot ? new Bot(savedLevel()) : null;
    this.ring = new Ring(this.rival.name);
    this.turf = new Turf(s);
    this.witness = bot ? null : new Witness(line, this.rival, () => this.track.silence(line.now()));
    this.brawl = new Brawl(s, line, {
      me: this.me, rival: this.rival, bot, owns: this.owns, aim: this.aimOf, known: this.known, hurt: this.hurt, number: this.number, toll: this.toll, perfect: this.perfect, count: this.counted, ache: this.ache, share: this.share, saw: (...sight) => this.witness?.saw(...sight), excuse: (deed) => this.witness?.excuse(deed), renumber: (from, to) => this.witness?.renumber(from, to), knuckles: (by) => knuckles(this.realm(by), line.now()),
      live: (by) => this.live && !this.locked && (!by || by !== this.stoppedOne),
    });
    this.track.onDeed = (deed) => this.brawl.play(this.rival, deed);
    for (const f of [this.me, this.rival]) {
      f.letFall = (word, weapon) => this.brawl.catch(word, weapon, f);
      f.carried = () => [this.brawl.things.held(f)?.model.root].filter((o) => o !== undefined);
      f.boosts.moves = this.owns(f);
    }
    s.stage.scene.add(this.ring.root);
    this.me.runner.edge = this.rival.runner.edge = RING;
    s.cam.snug = true;
    s.cam.locked = !s.cam.held;
    s.arena.cover.reset();
    this.me.corner();
    this.rival.corner();
    s.hud.set({ phase: "intro", hp: FULL, bossHp: FULL, bossHpMax: FULL, breath: 1, shield: 0, busy: null, used: [], timeLeft: null, bossLine: null, banner: null, escape: null, caught: null, anger: 0, cut: null });
    this.tell({ spent: [], won: null });
    this.opening();
  }

  /** Pictures for the health plates, taken by the game before the first bell. */
  portraits(rival: string | null): void {
    this.faces.rival = rival;
    this.tell({});
  }

  private tell(patch: Partial<DuelHud>): void {
    const { players, bot, training, round, winner, walkover, disputed, lastWord, seat } = this.score;
    const old = this.s.hud.get().duel;
    const name = this.rival.name, kos = players[1 - seat]!.kos, face = this.faces.rival;
    const rival = old?.rival.name === name && old.rival.kos === kos && old.rival.face === face ? old.rival : { name, kos, face };
    this.s.hud.set({
      duel: {
        spent: old?.spent ?? [], won: winner === null ? null : winner === seat, count: old?.count ?? 0, ...patch,
        bot, training, round, walkover, disputed, lastWord, rematch: this.score.rematch, mine: players[seat]!.kos, rival,
      },
    });
  }

  /** Tells the health plates who is how strong. */
  private badges(): void {
    this.s.hud.set({ boosts: this.me?.boosts.chips ?? [], rivalBoosts: this.rival?.boosts.chips ?? [] });
  }

  private owns = (f: Fighter): boolean => f === this.me || this.bot !== null;
  private other = (f: Fighter): Fighter => (f === this.me ? this.rival : this.me);
  private of = (seat: number): Fighter => (seat === this.me.seat ? this.me : this.rival);

  /* ---------------- news from the server ---------------- */

  private synced = false;
  /** What the bars show while somebody lies on the floor. The server has filled them for the next round already. */
  private lying: { mine: number; theirs: number } | null = null;

  sync(score: Score): void {
    const old = this.score;
    this.score = score;
    if (score.round !== old.round && score.state === "live") this.roundOver(old, score);
    const mine = this.lying?.mine ?? score.players[score.seat]!.hp;
    if (!this.owing || score.round !== old.round) this.s.hud.set({ hp: mine });
    const theirs = score.players[1 - score.seat]!.hp, lost = old.players[1 - score.seat]!.hp - theirs;
    this.s.hud.set({ bossHp: this.lying?.theirs ?? theirs });
    if (lost > 0 && score.round === old.round) this.number(this.rival, -this.brawl.counted(lost));
    // The dummy gets up at once, so it is told in a word.
    if (score.training && lost < -30) {
      this.s.popups.add("Knocked out!", this.rival.base(new Vector3()).setY(3), P.bulb, 0.7, 1.6, 1);
      this.ring.hush(1300);
      this.s.arena.crowd.cheer(1);
    }
    if (score.state === "final" && (!this.synced || old.state === "live")) this.lastCall(old, score);
    this.synced = true;
    if (score.state === "over" && old.state !== "over") {
      this.ending = "waiting";
      this.endedFor = 0;
      if (old.state === "live" && !score.walkover) this.lastCall(old, score);
      else if (this.live) this.stop();
    }
    this.tell({});
  }

  words(list: readonly Word[]): void {
    const first = this.known.size === 0;
    for (const w of list) {
      const old = this.known.get(w.id);
      this.known.set(w.id, w);
      if (!old) this.order.push(w.id);
      if (w.round < this.score.round) continue;
      const by = this.of(w.seat);
      if (w.outcome === "broken" && old && old.outcome !== "broken") this.broken(by, w);
      if (w.state === "refused" || w.outcome === "broken") {
        if (by.forging?.word?.id === w.id) by.hush();
        by.queue = by.queue.filter((q) => q.id !== w.id);
        if (w.state === "refused" && old?.state !== "refused" && !first && !this.owns(by)) this.puzzled(by);
        continue;
      }
      if (!old) {
        // Keep what is still usable after a reload, including dives and countdowns.
        if (this.startingKeys.delete(w.key) && w.state === "ready" && !w.final && !this.lies(w)) {
          if (w.recipe?.boost === "fly" && w.holder !== null) this.brawl.soar(w);
          if (w.goesAt === null || w.goesAt <= this.line.now()) continue;
        }
        if (by.forging && !by.forging.word && ideaKey(cleanShout(by.forging.shout)) === w.key) by.know(w);
        else if (by.busy || !(this.live || w.final)) by.queue.push(w);
        else by.open(w.shout, w);
      } else if (by.forging?.word?.id === w.id) by.know(w);
      // Said in one round and invented in the next, or it took so long that the mouth had given up. It is paid for, so it comes.
      else if (w.state === "ready" && old.state === "forging" && !by.queue.some((q) => q.id === w.id)) by.queue.push(w);
      else by.queue = by.queue.map((q) => (q.id === w.id ? w : q));
      if (by.act?.word.id === w.id) by.act.word = w;
      // Their browser judged the hit, so the number appears when their news arrives.
      const change = w.landed - (old?.landed ?? 0);
      if (old && change && !w.clash && !this.owns(this.struck(w))) {
        this.number(this.struck(w), change);
        if (change < 0 && !old.landed && w.holder === null && !w.outcome) this.label(this.struck(w), w.recipe!);
        if (change < 0) this.toll(this.other(this.struck(w)), this.struck(w), -change, w.recipe!);
      }
      if (w.outcome === "parry" && old && !old.outcome && !this.owns(this.struck(w))) {
        const a = [by.act, ...this.litter].find((x) => x?.word.id === w.id);
        this.riposte(by, this.other(by), w, a ?? null);
      }
      if (w.outcome === "dodge" && old && !old.outcome && !this.owns(this.struck(w))) this.s.popups.add("Perfect dodge", this.struck(w).base(new Vector3()).setY(2.6), P.bulb, 0.5, 1.2, 1);
      if (w.state === "ready" && old?.state !== "ready") this.announce(w, by);
    }
    const spent = this.order.flatMap((id) => {
      const w = this.known.get(id)!;
      return w.state === "refused" ? [] : [{ key: w.key, name: w.recipe?.name ?? w.shout, mine: w.seat === this.me.seat, hurt: w.worth?.side === "foe" || w.holder !== null ? Math.max(0, Math.round(-w.landed)) : 0, final: w.final, worldFirst: w.worldFirst }];
    });
    this.tell({ spent });
  }

  /** Is it a thing that somebody can still use in this round? */
  private lies(w: Word): boolean {
    const item = w.recipe && w.worth && w.round === this.score.round ? itemOf(w.recipe, w.worth.amount) : null;
    return item !== null && item.grip !== "wings" && w.used < item.uses;
  }

  /** Whose health a word changes. */
  private struck(w: Word): Fighter {
    if (w.holder !== null) return this.other(this.of(w.holder));
    const own = w.worth?.side === "self" || w.worth?.side === "boost" || (w.worth?.heals ?? 0) > 0;
    return own ? this.of(w.seat) : this.other(this.of(w.seat));
  }

  private announce(w: Word, by: Fighter): void {
    const { recipe, worth } = w;
    if (!recipe || !worth) return;
    const mine = by === this.me;
    if (mine) find(recipe);
    if (w.clash) {
      this.s.banner(mine ? "You answer with" : `${by.name} answers with`, recipe.name, mine ? P.bulb : P.lip, "Get ready to push!");
      return;
    }
    if (mine && worth.amount > 0) this.s.hud.set({ edge: false });
    const who = mine ? "You" : by.name;
    if (w.worldFirst) {
      this.s.banner("Never spoken before, by anyone", recipe.name, P.lip, recipe.line, true);
      this.s.sound.worldFirst();
      this.s.particles.confetti(by.hold(new Vector3()), 40);
    } else if (worth.hot) this.s.banner(mine ? "Hot word, hits harder" : `${who} took a hot word`, recipe.name, mine ? P.bulb : P.lip, recipe.line, true);
    else if (worth.side === "gift") this.s.banner(mine ? "That is no weapon" : `${who} got soft`, recipe.name, P.teal, mine ? `${this.rival.name} loves it.` : "A present, for you.", !mine);
    else if (worth.side === "self") this.s.banner(mine ? "That only hurts you" : `${who} said the wrong thing`, recipe.name, P.lip, mine ? "Choose words that hit." : "Enjoy the show.", !mine);
    else if (worth.side === "boost") this.s.banner(mine ? "You power up" : `${who} powers up`, recipe.name, mine ? P.teal : P.rust, mine ? BOOST[recipe.boost!].tells : BOOST[recipe.boost!].title, true);
    else if (itemOf(recipe, worth.amount) && !w.final) this.s.banner(mine ? "Pick it up" : `${who} drops`, recipe.name, mine ? P.bulb : P.rust, "Whoever grabs it first can use it.", true);
    else this.s.banner(mine ? (w.inventor ? `Invented by ${w.inventor}` : "You say") : `${who} says`, recipe.name, mine ? P.bulb : P.rust, recipe.line, true);
    this.s.arena.screen.show({ kind: "word", word: w.worldFirst ? "World first!" : `${recipe.name}!`, tone: mine ? P.bulb : P.lip, note: who.toUpperCase() });
  }

  /* ---------------- saying things ---------------- */

  private get speaking(): boolean {
    const { state, winner, seat } = this.score;
    return (state === "live" && this.live) || (state === "final" && winner === seat);
  }

  shout(raw: string): boolean {
    const shout = cleanShout(raw);
    // Whatever the microphone hears now is a scream, and screams push.
    if (!this.speaking || shout.length < 2 || this.clash) return false;
    if (this.stoppedOne === this.me) {
      this.s.sound.buzz();
      return true;
    }
    if (this.me.busy) {
      // Said a moment too early. The newest thought waits for the mouth to be free.
      this.waiting = raw;
      return true;
    }
    if (senseOf(raw) === "nonsense") {
      this.babble(titleOf(shout));
      // Only the server can take the mana.
      void this.line.say(raw, false, this.brawl.spot(this.me)).catch(() => {});
      return true;
    }
    if (this.score.state === "live" && this.tooBig(shout) && !this.mayBig(this.me) && !findRepeat(ideaKey(shout), this.score.usedKeys)) {
      const hype = this.score.players[this.me.seat]!.hype;
      this.shut(titleOf(shout), filled(hype), hype.used >= HYPE.most);
      return true;
    }
    const plain = this.score.state === "live" ? costOf(shout) : null, cost = plain && Math.round(plain * this.s.hud.get().price);
    if (cost !== null && this.mana(this.me) < cost - 1 && !findRepeat(ideaKey(shout), this.score.usedKeys)) {
      this.dry(titleOf(shout), cost);
      return true;
    }
    void this.utter(this.me, shout, raw);
    return true;
  }

  /** No attack at all. Nothing appears, and the breath is gone. */
  private babble(name: string): void {
    const { hud } = this.s;
    this.s.sound.buzz();
    this.s.banner("That is no attack", name, P.lip, this.score.state === "live" ? `${MANA.waste} mana gone. Say something that hurts.` : "Say something that hurts.");
    hud.set({ dry: hud.get().dry + 1 });
  }

  private mana(f: Fighter): number {
    return manaNow(this.score.players[f.seat]!.mana, this.score.since, this.line.now());
  }
  private hype = (f: Fighter): Hype => this.score.players[f.seat]!.hype ?? CALM;
  /** Is this a word for a full meter? The armory may know more, then the server says so. */
  private tooBig = (shout: string): boolean => costOf(shout) === MANA.big || (costOf(shout) === null && soundsLikePower(shout));
  private mayBig(f: Fighter): boolean {
    return unlocked(this.hype(f), (this.other(f).charging?.goesAt ?? 0) > this.line.now());
  }
  private fever(f: Fighter): Fever {
    const h = this.hype(f);
    return { fill: Math.round(filled(h) * 100) / 100, ready: this.mayBig(f), spent: h.used >= HYPE.most, used: h.used };
  }
  /** The crowd has not seen enough yet. The word is not used up. */
  private shut(name: string, fill: number, spent: boolean): void {
    const { hud, sound } = this.s;
    sound.buzz();
    this.s.banner(spent ? "Two big ones are all you get" : "The crowd wants a show first", name, P.lip, spent ? "Win it with your hands and small words." : `Hype ${Math.round(fill * 100)}%. Dodge late, parry, land combos.`);
    hud.set({ shut: hud.get().shut + 1 });
  }
  /** The word is too expensive right now. It is not used up. */
  private dry(name: string, need: number): void {
    const have = Math.floor(this.mana(this.me)), { hud } = this.s;
    this.s.sound.buzz();
    this.s.banner("Not enough mana", name, P.lip, `Needs ${need}, you have ${have}. Wait ${Math.max(1, Math.ceil((need - have) / MANA.rate))} s, or parry.`);
    hud.set({ dry: hud.get().dry + 1 });
  }

  /** Somebody lost too much health while the big one counted down. */
  private broken(by: Fighter, w: Word): void {
    const mine = by === this.me, at = by.base(new Vector3()).add(new Vector3(0, 2.4, 0));
    if (by.act?.word.id === w.id && by.act.step) by.act.parried = by.act.missed = by.act.dud = true;
    else if (by.act?.word.id === w.id || by.forging?.word?.id === w.id) by.shatter();
    if (mine) this.s.hud.set({ busy: null });
    this.s.particles.burst({ at, bit: "shard", count: 22, color: [ELEMENT_COLOR[w.recipe!.el]!, P.tooth], speed: 11, size: 0.36, gravity: 16, life: 0.9 });
    this.s.particles.impact(at, 1.8, P.tooth);
    this.s.sound.power("shatter");
    this.s.cam.shake(0.4);
    this.s.freeze(0.08);
    this.s.banner(mine ? "They broke your" : "You broke their", w.recipe!.name, mine ? P.lip : P.bulb, mine ? `${this.rival.name} gets ${MANA.broke} mana.` : `${MANA.broke} mana for you.`);
    this.s.arena.crowd.cheer(1);
    this.s.sound.cheer(1);
  }

  /** Shows both countdowns, over the heads and on the screen. */
  private countdowns(dt: number, now: number): void {
    const { hud, stage, particles, sound } = this.s;
    let shown: ReturnType<typeof hud.get>["charge"] = null;
    for (const f of [this.me, this.rival]) {
      const w = this.live && !this.locked ? f.charging : null, on = this.omens.get(f), left = w ? (w.goesAt! - now) / 1000 : 0;
      if (on && on.id !== w?.id) {
        on.omen.end();
        this.omens.delete(f);
      }
      if (!w || left < -GRACE) continue;
      const { omen } = this.omens.get(f) ?? this.omens.set(f, { id: w.id, omen: new Omen({ root: f.stage, particles, sound }, () => f.base(new Vector3()), w.recipe!.el === "none" ? P.amber : ELEMENT_COLOR[w.recipe!.el]!) }).get(f)!;
      omen.update(dt, left, stage.camera.quaternion);
      // The one that threatens me is the one to read.
      if (!shown || f === this.rival) shown = { id: w.id, name: w.recipe!.name, mine: f === this.me, left: Math.min(3, Math.max(0, Math.ceil(left))), strain: Math.min(1, this.score.players[f.seat]!.strain / BREAK), clash: w.clash };
    }
    const old = hud.get().charge;
    if (shown?.id !== old?.id || shown?.left !== old?.left || shown?.strain !== old?.strain || shown?.clash !== old?.clash) hud.set({ charge: shown });
    for (const f of [this.me, this.rival]) {
      const key = f === this.me ? "hype" : "rivalHype", was = hud.get()[key], fever = this.fever(f);
      if (was.fill === fever.fill && was.ready === fever.ready && was.used === fever.used) continue;
      hud.set({ [key]: fever });
      if (fever.ready && !was.ready && this.live) this.hot(f);
    }
  }

  /** The meter is full. Everybody hears it, because now something is going to happen. */
  private hot(f: Fighter): void {
    const mine = f === this.me, at = f.base(new Vector3());
    this.s.sound.ready();
    this.s.sound.cheer(1.1);
    this.s.arena.crowd.cheer(1);
    this.s.particles.ring(at.clone().setY(at.y + 0.08), 3.4, "#ffb21f", 0.6);
    this.s.particles.burst({ at: at.setY(at.y + 0.6), bit: "flame", count: 14, color: ["#ffb21f", "#ff5a1f"], speed: 5, size: 0.4, gravity: -5, life: 0.7 });
    this.s.popups.add(mine ? "Mega ready!" : `${f.name} has a mega`, at.setY(at.y + 2.6), mine ? P.bulb : P.lip, 0.56, 1.6, 1);
  }

  /* ---------------- stopped time ---------------- */

  private stopping = false;
  /** While the clock stands, one of the two is a statue, and so is everything around them. */
  private stopTime(now: number): Fighter | null {
    const { halt } = this.score, { hud, stage, sound } = this.s;
    const frozen = this.live && standsStill(halt, now) ? this.of(1 - halt.by) : null;
    if (frozen) {
      const left = (halt!.until - now) / 1000, second = Math.ceil(left);
      if (!this.stopping) {
        this.stopping = true;
        sound.silence(left);
        sound.power("freeze");
      }
      if (hud.get().stopped?.left !== second) {
        hud.set({ stopped: { mine: frozen !== this.me, left: second } });
        // The only clock that still runs.
        sound.tink();
      }
      stage.cinema.still = Math.min(1, left * 3);
      // Nobody is saved by a roll that never ends.
      frozen.runner.rolling = frozen.parrying = 0;
      if (this.owns(frozen)) frozen.runner.stun = 0.05;
    } else if (this.stopping) {
      this.stopping = false;
      stage.cinema.still = 0;
      hud.set({ stopped: null });
      this.s.flash(0.4);
      sound.power("shatter");
      this.s.cam.shake(0.3);
    }
    return frozen;
  }
  /** Everything but the crowd's phones stands still. */
  get still(): boolean {
    return this.stopping;
  }
  /** The color drains out of the world, and the name is said. Then the server's stop begins. */
  private hush(by: Fighter, recipe: Recipe): (dt: number) => boolean {
    const { hud, sound, particles, stage } = this.s, at = by.base(new Vector3()).add(new Vector3(0, 1.2, 0));
    let t = 0;
    by.setPose("call");
    hud.set({ cut: { id: this.ids(), kind: "call", big: recipe.name, small: "", tone: "#d8f0ff", ...(by === this.me ? {} : { face: this.faces.rival }) } });
    sound.power("domain");
    this.s.impact(0.12, true);
    for (const [size, life] of [[5, 0.5], [12, 0.7], [24, 0.9]] as const) particles.ring(at, size, "#d8f0ff", life, stage.camera.quaternion);
    return (dt) => {
      t += dt;
      const { halt } = this.score, now = this.line.now();
      if (!this.stopping) stage.cinema.still = Math.min(1, t * 1.6);
      if (t < 0.5 || (halt?.by === by.seat && now < halt.from && t < 2)) return false;
      hud.set({ cut: null });
      if (!halt || now >= halt.until) stage.cinema.still = 0;
      return true;
    };
  }

  /* ---------------- places and pushing ---------------- */

  /** What the server knows about both: what sticks to them, what they lost or stole, whose place this is. */
  private conditions(dt: number, now: number): void {
    const { me, rival, score } = this, { hud } = this.s;
    let on: Ground | null = null;
    for (const f of [me, rival]) {
      const p = score.players[f.seat]!, mine = f === me, foe = this.other(f);
      const old = mine ? hud.get().ails : hud.get().rivalAils;
      const active = this.ailments;
      active.length = 0;
      if (this.live) for (const a of p.ails) if (a.until > now) active.push(a.kind);
      if (old.length !== active.length || active.some((kind, i) => kind !== old[i])) {
        f.ails = active.slice();
        hud.set(mine ? { ails: f.ails } : { rivalAils: f.ails });
      } else f.ails = old;
      // Fire goes out when they roll.
      if (this.owns(f) && f.runner.rolling > 0 && now > this.doused && f.ails.some((a) => a === "burn" || a === "scorch")) {
        this.doused = now + 900;
        this.line.putOut(!mine);
        this.s.popups.add("Put out", f.base(new Vector3()).setY(f.runner.at.y + 2.6), P.teal, 0.46, 1.1, 1);
        f.puff(8);
      }
      const law = this.realm(foe);
      f.ground = law ? (LAWS[law.world]!.pace ?? REALM.pace) : 1;
      // Its scene comes first.
      const realm = this.live && !(f.act?.word.goesAt && !f.act.step) && this.realm(f);
      if (realm) on = { id: `${realm.world} ${realm.name}`, world: realm.world, name: realm.name, mine, left: (realm.until - Math.max(now, standsStill(score.halt, now) ? score.halt.until : 0)) / 1000, hurt: realm.hurt, owner: f.runner.at, facing: this.facing.subVectors(foe.runner.at, f.runner.at) };
      this.agree(f, p.boosts, now);
    }
    // While scenes play they show worlds of their own.
    this.turf.update(dt, on, this.locked);
    hud.set({ price: rateIn(score.players[me.seat]!.realm, score.players[rival.seat]!.realm, now) });
  }

  /** Boosts that the server took away or handed to the other one. */
  private agree(f: Fighter, list: Score["players"][number]["boosts"], now: number): void {
    if (!list.length && !this.seen.size) return;
    const until = now + 300;
    for (const c of f.boosts.chips) if (this.seen.has(`${f.seat} ${c.kind}`) && !list.some((b) => b.until > until && b.kind === c.kind)) f.boosts.end(c.kind);
    for (const [key] of this.seen) if (key.startsWith(`${f.seat} `) && !list.some((b) => b.until > until && key === `${f.seat} ${b.kind}`)) this.seen.delete(key);
    for (const b of list) {
      if (b.until <= until) continue;
      const key = `${f.seat} ${b.kind}`, since = this.seen.get(key);
      if (since === undefined) this.seen.set(key, now);
      // Usually it is only a moment ahead of the picture. After a while it must be stolen.
      else if (since > 0 && now - since > 900) {
        this.seen.set(key, 0);
        if (!f.boosts.has(b.kind) && this.live) f.boosts.give(boostRecipe(BOOST[b.kind].title, b.kind)!, (b.until - now) / 1000);
      }
    }
  }

  /** Two big attacks meet. Hammering and screaming decide, the server counts. */
  private struggle(dt: number, now: number): void {
    const { struggle } = this.score, { me, rival, s } = this;
    if (!this.clash && struggle && struggle.won === undefined && this.live && now >= struggle.at + GRACE * 1000 && now < struggle.at + STRUGGLE.ms + 2000) {
      const camp = (f: Fighter) => ({ ...struggle.sides[f.seat]!, chest: () => f.base(new Vector3()).add(new Vector3(0, 1.3 * f.boosts.size, 0)) });
      for (const f of [me, rival]) {
        f.setPose("brace");
        if (this.owns(f)) f.runner.vel.set(0, 0, 0);
      }
      // Pushes are cumulative. After a reload the server already counted the first ones.
      this.clash = { at: struggle.at, mine: struggle.force[me.seat]!, bot: this.bot ? struggle.force[rival.seat]! : 0, count: 0, sent: 0, view: new Clash(s, [camp(me), camp(rival)], (own) => this.decided(own)) };
      this.waiting = null;
      s.hud.set({ busy: null, escape: null });
    }
    const { clash } = this;
    if (!clash) return;
    const same = struggle?.at === clash.at, sign = me.seat === 0 ? 1 : -1;
    if (!clash.view.over) {
      clash.mine += dt * STRUGGLE.voice * MathUtils.clamp((me.loudness - 0.2) / 0.45, 0, 1);
      // Shows no more than the server counts.
      clash.mine = Math.min(clash.mine, mostPushes(now - clash.at));
      const theirs = same ? struggle.force[rival.seat]! : 0, force = me.seat === 0 ? [clash.mine, Math.max(theirs, clash.bot)] : [Math.max(theirs, clash.bot), clash.mine];
      // The bot has two fingers, and gets nervous when it falls behind.
      if (this.bot) clash.bot += dt * MathUtils.clamp(this.bot.temper.pushes + Math.sin(this.time * 2.1) * 1.8 + (clash.mine - clash.bot) * 0.07, 2, 9.5);
      if (now - clash.sent > 220) {
        clash.sent = now;
        this.line.push(clash.mine, false);
        if (this.bot) this.line.push(clash.bot, true);
      }
      const by = same ? sign * lead(struggle.start, force) : 0, pos = MathUtils.clamp(0.5 + by / (2 * STRUGGLE.gap), 0, 1);
      if (same && struggle.won !== undefined) clash.view.finish(struggle.won < 0 ? null : struggle.won === me.seat);
      // Nobody will ever decide this one.
      else if (!same || now > clash.at + STRUGGLE.ms + 4000 || !this.live) clash.view.finish(null);
      if (same) s.hud.set({ struggle: { mine: struggle.sides[me.seat]!.name, theirs: struggle.sides[rival.seat]!.name, pos: Math.round(pos * 100) / 100, why: struggle.why, left: Math.max(0, Math.ceil((clash.at + STRUGGLE.ms - now) / 1000)), pushes: clash.count } });
      if (clash.view.update(dt, pos)) this.unlock();
    } else if (clash.view.update(dt, 0.5)) this.unlock();
  }
  private unlock(): void {
    this.clash!.view.end();
    this.clash = null;
    for (const f of [this.me, this.rival]) if (f.pose === "brace") f.setPose("none");
    this.s.hud.set({ struggle: null });
  }

  /** One of them broke through. */
  private decided(own: boolean | null): void {
    const { me, rival } = this, { struggle } = this.score, hurts = struggle?.hurts ?? 0;
    this.s.hud.set({ struggle: null });
    if (!struggle) return;
    const losers = own === null ? [me, rival] : [own ? rival : me];
    for (const f of losers) {
      const side = struggle.sides[this.other(f).seat]!, word = [...this.known.values()].reverse().find((w) => w.recipe?.name === side.name);
      for (const m of f.hero.skin) m.matter.uFlash.value = 0.9;
      // Whoever is on the floor already stays there.
      if (!f.down) f.hero.rig.play(heroClips.hurt);
      if (this.owns(f)) f.runner.knock(this.other(f).runner.at, 15);
      const effect = own !== null && word?.recipe && afterOf(word.recipe);
      if (effect && this.owns(f)) f.runner.stun = Math.max(f.runner.stun, effect.stun ?? 0);
      this.number(f, -hurts);
    }
    this.s.sound.cheer(1.2);
    this.s.arena.crowd.cheer(1);
    // The round is already over, and its banner says how.
    if (!this.live) return;
    if (own === null) return this.s.banner("Nobody gives in", "Draw", P.bulb, "It blows up in both faces.");
    const name = struggle.sides[own ? me.seat : rival.seat]!.name;
    this.s.banner(own ? "You broke through with" : `${rival.name} broke through with`, name, own ? P.bulb : P.lip, hurts === 0 && this.score.halt ? "Time stands still." : struggle.sides[own ? me.seat : rival.seat]!.world === null ? undefined : own ? "The arena is yours." : "You are in their world now.");
  }

  private later(run: () => void, ms: number): void {
    const timers = this.timers ??= new Set();
    const timer = setTimeout(() => {
      timers.delete(timer);
      run();
    }, ms);
    timers.add(timer);
  }

  /** `raw` is what was really said. "Throw a piano" is an attack, and only "piano" flies through the air. */
  private async utter(by: Fighter, shout: string, raw = shout): Promise<void> {
    if (by !== this.me && senseOf(raw) === "nonsense") {
      this.puzzled(by);
      void this.line.say(raw, true, this.brawl.spot(by)).catch(() => {});
      return;
    }
    by.open(shout, null);
    const mine = by.forging!, { round } = this.score;
    if (by === this.me) this.s.hud.set({ busy: shout });
    const reply = await this.line.say(raw, by !== this.me, this.brawl.spot(by)).catch((): Reply => ({ status: "offline" }));
    // The news that a word was turned away may be faster than this reply. Then the mouth is already free, but the reason still counts.
    if (this.disposed || reply.status === "said" || (by.forging !== mine && (by.forging || reply.status === "offline" || this.score.round !== round))) return;
    // A slow forge outlasts the wait, but the server has the word and its news brings the weapon. Unless it never comes.
    if (reply.status === "offline" && mine.word) {
      await new Promise<void>((done) => this.later(done, 8000));
      if (by.forging !== mine || this.score.round !== round) return;
    }
    by.hush();
    if (by !== this.me) return reply.status === "nonsense" ? this.puzzled(by) : undefined;
    this.s.hud.set({ busy: null });
    this.s.sound.buzz();
    if (reply.status === "repeat") {
      this.s.banner(reply.mine ? "Every idea works once" : `${this.rival.name} was faster`, reply.mine ? "You said that!" : "Already said!", P.lip, `${reply.original} is gone for both of you.`);
      this.s.hud.set({ caught: ideaKey(shout) });
      this.later(() => this.s.hud.set({ caught: null }), 1500);
      this.s.arena.crowd.cheer(0.4);
    } else if (reply.status === "refused") this.s.banner("Even this game says no", "Not that word", P.lip, "Try another attack.");
    else if (reply.status === "nonsense") this.babble(titleOf(shout));
    else if (reply.status === "dry") this.dry(reply.name, reply.need);
    else if (reply.status === "locked") this.shut(reply.name, reply.filled, reply.spent);
    else if (reply.status === "offline") this.s.banner("The line is bad", "Say it again", P.lip);
  }

  /** All that others see of a word that is no attack. */
  private puzzled(by: Fighter): void {
    // Above the name plate, which would cover it.
    this.s.popups.add("?", by.base(new Vector3()).setY(by.runner.at.y + 3.7), P.bulb, 0.9, 1.4, 0.6);
  }

  /** Nobody can move while a domain opens, while the last word plays, or while two big ones push. */
  get locked(): boolean {
    return this.me.staged || this.rival.staged || this.clash !== null;
  }

  /** Arms up at the right moment sends the attack back. */
  parry(): boolean {
    if (this.mash() || this.locked || !this.me.parry()) return false;
    this.s.sound.blade();
    return true;
  }

  /** The button of the hands: punch, swing, shoot, or dive while flying. */
  attack(down: boolean): void {
    if (down && this.mash()) return;
    this.brawl.pull(this.me, down);
  }
  /** E: takes what lies there instead of what is in the hand. In the air with nothing to take it dives. */
  grab(): void {
    if (this.mash()) return;
    if (this.s.hud.get().near) this.brawl.swap();
    else this.brawl.use(this.me, true);
  }

  get pushing(): boolean {
    return this.clash !== null;
  }
  /** Any key counts while two attacks push. False when there is nothing to push. */
  mash(): boolean {
    const { clash } = this;
    if (!clash || clash.view.over) return this.clash !== null;
    clash.mine++;
    clash.count++;
    clash.view.kick();
    this.s.sound.tink();
    return true;
  }

  /** Ideas from the crowd that nobody has used in this match. */
  hints(count: number): string[] {
    const from = this.known.size * 5;
    const fresh = (list: readonly string[], n: number) => {
      const left = list.filter((h) => !findRepeat(ideaKey(h), this.score.usedKeys));
      return Array.from({ length: Math.min(n, left.length) }, (_, i) => left[(from + i) % left.length]!);
    };
    if (this.score.state === "final") return fresh(IDEAS, count);
    // What the last hit left on them is worth more than any new idea.
    const [chance] = openings(this.rival.ails), next = chance ? fresh(chance.say, 1) : [];
    if (next.length) return [...next, ...fresh(IDEAS.filter((w) => costOf(w) !== MANA.big), count - 1)];
    // One idea that hurts, one that helps. With a full meter, one that ends rounds.
    const big = this.mayBig(this.me), small = IDEAS.filter((w) => costOf(w) !== MANA.big);
    return [...(big ? fresh(IDEAS.filter((w) => costOf(w) === MANA.big), 1) : fresh(small, count - 1)), ...fresh(BOOST_WORDS, 1)];
  }

  /* ---------------- rounds ---------------- */

  /** Both step up: past one shoulder, then past the other. */
  private opening(): void {
    const mine = this.me.runner.at.z > 0 ? 1 : -1;
    this.s.cam.face(mine > 0 ? Math.PI : 0);
    this.s.cam.play({ from: new Vector3(3.4 * mine, 1.3, (4.4 - SIZE.corner) * mine), to: new Vector3(2.2 * mine, 1.25, (3.2 - SIZE.corner) * mine), look: new Vector3(0, 1.35, -SIZE.corner * mine), fov: 44, time: 1.9, hold: true });
    this.s.arena.screen.show({ kind: "boss", name: `${this.me.name} vs ${this.rival.name}`, title: this.score.training ? "Say anything, it is free" : "First to two knockouts" });
    this.s.arena.crowd.mood = 0.5;
    this.s.sound.startMusic();
    this.s.sound.intensity = 0.4;
    this.rival.hero.rig.play(heroClips.call);
  }

  private roundOver(old: Score, score: Score): void {
    const won = score.players.findIndex((p, i) => p.kos > old.players[i]!.kos);
    this.stop();
    const left = (seat: number) => (seat === won ? old.players[seat]!.hp : 0);
    this.lying = { mine: left(this.me.seat), theirs: left(this.rival.seat) };
    this.s.hud.set({ phase: "ko" });
    if (won < 0) this.s.banner("Both are down", "A draw", P.bulb, "Nobody gets this one.");
    else this.fall(this.of(1 - won), "Knockout!");
    this.s.arena.screen.show({ kind: "word", word: won < 0 ? "Draw" : `${this.of(won).name}!`, note: `Round ${old.round}`, tone: P.bulb });
  }

  /** Two knockouts. The winner may say one last thing. */
  private lastCall(old: Score, score: Score): void {
    const won = score.winner === this.me.seat;
    this.stop();
    if (score.players.some((p, i) => p.kos > old.players[i]!.kos)) this.fall(this.of(1 - score.winner!), won ? "Final word" : "Speechless", won ? "Say one last new thing. Make it count." : `${this.rival.name} gets the last word.`);
    this.s.hud.set({ phase: "final" });
    this.s.arena.crowd.mood = 0.85;
    this.s.arena.screen.show({ kind: "word", word: "Finish it!", note: "One last new idea", tone: P.lip });
    this.s.sound.intensity = 1;
  }

  private stop(): void {
    this.live = false;
    this.witness?.clear();
    this.warned = Math.max(0, this.warned - 3);
    this.stopTime(this.line.now());
    this.waiting = null;
    for (const f of [this.me, this.rival]) {
      // The blow that ended it may finish flying.
      if (f.act?.step) {
        f.hush();
        f.queue = [];
      } else f.drop();
    }
    this.s.hud.set({ busy: null, escape: null, timeLeft: null, edge: false });
    for (const f of [this.me, this.rival]) f.boosts.clear();
    this.calm();
    this.turf.clear();
    this.brawl.clear();
    this.s.marks.clear();
    this.s.sound.bell();
  }

  private calm(): void {
    for (const { omen } of this.omens.values()) omen.end();
    this.omens.clear();
    this.s.hud.set({ charge: null });
  }

  private fall(who: Fighter, text: string, sub?: string): void {
    const up = this.other(who), { cam, particles, sound } = this.s, at = who.runner.at.clone();
    who.down = true;
    who.hero.rig.play(heroClips.knockout);
    up.hero.rig.play(heroClips.cheer);
    this.s.impact(0.16, true);
    particles.explode(who.base(new Vector3()).add(new Vector3(0, 1.2, 0)), 1.5, P.bulb, 0.8);
    sound.boom();
    cam.shake(0.6);
    if (this.owns(who)) {
      who.runner.knock(up.runner.at, 15);
      who.runner.launch(6.4);
    }
    // Low and from the side, on the side with more room, along with the body.
    const away = at.clone().sub(up.runner.at).setY(0).normalize(), side = new Vector3(away.z, 0, -away.x);
    if (at.clone().addScaledVector(side, 5).length() > at.clone().addScaledVector(side, -5).length()) side.negate();
    const eye = at.clone().setY(at.y + 1.3);
    cam.play(inside({ from: at.clone().addScaledVector(away, 0.6).addScaledVector(side, 6).setY(0.95), to: at.clone().addScaledVector(away, 2.4).addScaledVector(side, 4.4).setY(1.25), look: eye, fov: 52, fovTo: 46, time: 1.7, hold: this.score.state === "live" }));
    let flown = 0, lies = false;
    const target = new Vector3();
    const step = (dt: number) => {
      const { x, y, z } = who.runner.at;
      flown += dt;
      // The body lies with the feet where it stood, so its middle is a little further on.
      eye.lerp(target.set(x + away.x * 0.5, y + (flown < 0.4 ? 1.1 : 0.55), z + away.z * 0.5), 1 - Math.exp(-dt * 14));
      if (lies || flown < 0.46 || y > who.runner.floor + 0.05) return flown > 4;
      lies = true;
      sound.land();
      sound.smack(1);
      cam.shake(0.45);
      who.puff(14);
      return false;
    };
    this.returns.push({ step });
    this.s.banner(who === this.me ? `${this.rival.name} scores` : `${who.name} is down`, text, who === this.me ? P.lip : P.bulb, sub);
    this.s.slowDown(0.3, 1);
    this.s.sound.cheer(1.4);
    this.s.arena.crowd.cheer(1);
    this.s.particles.burst({ at: who.base(new Vector3()).setY(0.4), bit: "star", count: 16, color: [P.bulb, P.tooth], speed: 9, size: 0.45, gravity: 8, life: 0.7 });
  }

  /** The last word has landed, or never came. */
  private finish(at: Vector3 | null, tone: string = P.lip): void {
    this.ending = "fallen";
    this.endedFor = 0;
    const loser = this.of(1 - this.score.winner!), champion = this.other(loser);
    if (at) {
      this.s.impact(0.18, true);
      this.s.particles.explode(at, 2.6, tone, 1);
      this.s.sound.boom();
      loser.runner.knock(champion.runner.at, 16);
    }
    loser.down = true;
    loser.hero.rig.play(heroClips.fallen);
    champion.hero.rig.play(heroClips.cheer);
    this.s.particles.confetti(champion.base(new Vector3()).setY(6), 80);
    this.s.hud.set({ phase: "ko", busy: null, cut: null, timeLeft: null });
    this.s.arena.screen.show({ kind: "ko", word: this.score.lastWord ?? "Silence" });
    this.s.banner(this.score.lastWord ? `By ${this.score.lastWord}` : "No last word", champion === this.me ? "You win!" : `${champion.name} wins`, champion === this.me ? P.bulb : P.lip);
    this.s.arena.crowd.mood = 1;
    this.s.arena.crowd.cheer(1.2);
    this.s.sound.cheer(1.6);
    this.s.sound.bell();
    this.s.slowDown(0.25, 1.3);
    const c = champion.runner.at, l = loser.runner.at, away = new Vector3().subVectors(c, l).setY(0).normalize(), side = new Vector3(away.z, 0, -away.x);
    this.s.cam.play({ from: l.clone().addScaledVector(away, 1.5).addScaledVector(side, 5.5).setY(1.5), to: c.clone().addScaledVector(away, -3.6).addScaledVector(side, 1.6).setY(1.2), look: l.clone().setY(0.6), lookTo: c.clone().setY(1.35), fov: 50, fovTo: 44, time: 2.4, hold: true });
  }

  /* ---------------- frame ---------------- */

  update(dt: number, real: number, t: number, yaw: number, breath: number): void {
    this.time = t;
    const { hud, cam } = this.s;
    const now = this.line.now(), { state, since, seat, players } = this.score;
    const wait = (since - now) / 1000;
    if (state === "live") {
      if (!this.live && wait <= 0) this.start();
      else if (!this.live && wait <= READY_MS / 1000) {
        const count = Math.ceil(wait);
        if (this.me.down || this.rival.down || hud.get().phase !== "intro") this.newRound();
        if (hud.get().duel?.count !== count) {
          this.tell({ count });
          if (count <= 3) this.s.sound.tink();
        }
        if (wait < 1.7) cam.release();
      }
    } else if (state === "final") hud.set({ timeLeft: Math.max(0, Math.ceil(LAST_WORD_MS / 1000 + wait)) });
    if (state === "over") this.ended(real);

    this.conditions(real, now);
    this.struggle(real, now);
    const frozen = this.stopTime(now);
    const { me, rival, locked } = this;
    if (!frozen && this.returns.length) {
      const { returns } = this;
      let n = 0;
      for (const r of returns) if (!r.step(dt)) returns[n++] = r;
      returns.length = n;
    }
    if (!this.bot) rival.parrying = this.track.parrying ? 0.05 : 0;
    this.point(yaw);
    if (this.litter.length) {
      const { litter } = this;
      let n = 0;
      for (const a of litter) {
        if (a.word.seat === frozen?.seat || !a.step!(dt)) litter[n++] = a;
        else a.weapon.dispose();
      }
      litter.length = n;
    }
    // A power is a scene: everybody else waits until it is over.
    for (const f of [me, rival]) if ((!locked || f.staged) && f !== frozen) this.fight(f, dt);
    const free = (state === "live" && this.live && !locked) || (state === "final" && !locked);
    me.update(me === frozen ? 0 : dt, real, t, yaw, rival, free && me !== frozen, null);
    if (this.score.training) {
      // It stands there and takes it.
      rival.runner.want.x = rival.runner.want.y = 0;
      rival.update(rival === frozen ? 0 : dt, real, t, Math.atan2(me.runner.at.x - rival.runner.at.x, me.runner.at.z - rival.runner.at.z), me, free && rival !== frozen, null);
    } else if (this.bot) {
      const at = rival.runner.at, foe = me.boosts.guess.at;
      const speaks = rival === frozen ? false : state === "live" ? this.live : state === "final" && this.score.winner !== seat && now > since + 2200;
      this.bot.update(real, rival, me, speaks, leadOf(players[1 - seat]!.kos - players[seat]!.kos, players[1 - seat]!.hp - players[seat]!.hp), this.score.usedKeys, (w) => void this.utter(rival, w), this.brawl, this.mana(rival), this.realm(me) !== null || frozen === me, this.mayBig(rival));
      rival.update(rival === frozen ? 0 : dt, real, t, Math.atan2(foe.x - at.x, foe.z - at.z), me, free && rival !== frozen, null);
    } else rival.update(rival === frozen ? 0 : dt, real, t, 0, me, free, () => this.track.play(rival.runner, now, real));
    this.brawl.update(dt, t);
    this.witness?.update(real);
    this.countdowns(real, now);
    if (!this.bot && now - this.sent > 48) {
      this.sent = now;
      this.line.move(sampleOf(now, me.runner, me.hero.mouth, me.parrying > 0, this.mine, this.brawl.deed, breath));
    }
  }

  present(): void {
    const { rival, locked } = this, { hud } = this.s;
    const { x, y, z } = rival.runner.at, { phase } = hud.get();
    this.ring.place(x, y, z, fromLens(this.s, x, z), phase === "fight" && !locked && rival.offset.lengthSq() < 1 && !rival.held, rival.boosts.decoys);
    hud.set({ mana: Math.floor(this.mana(this.me)), rivalMana: Math.floor(this.mana(this.rival)), rivalBreath: Math.round(this.track.breath * 40) / 40 });
  }

  private newRound(): void {
    this.lying = null;
    this.me.drop();
    this.rival.drop();
    this.me.corner();
    this.rival.corner();
    this.s.cam.face(this.me.runner.at.z > 0 ? Math.PI : 0);
    this.s.cam.release();
    this.s.stage.cinema.reset();
    this.s.hud.set({ phase: "intro", cut: null, hp: FULL, bossHp: FULL });
    const { round } = this.score;
    this.s.banner(round > 1 ? "Old words stay used" : "First to two knockouts", `Round ${round}`, P.bulb);
  }

  private start(): void {
    if (this.me.down || this.rival.down) this.newRound();
    this.live = true;
    this.s.cam.release();
    this.s.hud.set({ phase: "fight" });
    this.tell({ count: 0 });
    this.s.sound.bell();
    this.s.arena.crowd.cheer(0.8);
    this.s.banner(this.score.round === 1 ? "Your mouth is the weapon" : "Say something new", "Fight!", P.lip, this.score.round === 1 ? "Say any attack. Each word works once, for both of you." : undefined);
  }

  private ended(real: number): void {
    this.endedFor += real;
    const { hud } = this.s, { phase } = hud.get();
    if (phase === "recap") return;
    if (this.score.disputed) return this.podium();
    if (this.ending === "waiting") {
      const last = [...this.known.values()].find((w) => w.final && w.state === "ready");
      // The last word is still flying. Without one there is nothing to wait for.
      if (!last || this.score.walkover || this.endedFor > 12) this.finish(null);
    } else if (this.ending === "fallen" && this.endedFor > 3.2) {
      this.recap(this.of(this.score.winner!));
    }
  }

  private fight(by: Fighter, dt: number): void {
    const foe = this.other(by);
    const waits = by.act && !by.act.step && !by.act.word.final ? by.act.word.goesAt : null;
    if (waits) {
      // The server names the moment, so it is the same in both browsers.
      const left = Math.max(0, (waits - this.line.now()) / 1000 + GRACE);
      by.act!.time = by.act!.windup - left;
      if (by.pose === "invoke" && by.posed > 2.1) by.setPose("invoke");
    }
    const ready = by.prepare(dt, this.s.stage.camera.quaternion);
    if (ready) this.release(by, foe, ready);
    const a = by.act;
    if (a && a.share > a.told && (a.quiet += dt) > TELL) this.report(a, foe, true);
    if (a?.step && !ready) {
      let n = 0;
      for (const z of a.zones) if ((z.left -= dt) > -0.1) a.zones[n++] = z;
      a.zones.length = n;
      const { chase, lands } = playOf(a.word.recipe!);
      // What streams out of the hands goes where they point, all the time. The rest was thrown and is on its way.
      if (!lands) this.pick(by, foe, a);
      const at = a.fixed ?? this.quarry(foe, a), speed = (a.fixed ? 15 : chase * (foe.boosts.has("ghost") ? 0.25 : 1)) * dt;
      const x = at.x - by.aim.x, z = at.z - by.aim.z, far = Math.hypot(x, z);
      if (far > 0.001 && !a.live) {
        by.aim.x += (x / far) * Math.min(far, speed);
        by.aim.z += (z / far) * Math.min(far, speed);
      }
      if (a.step(dt)) {
        a.weapon.dispose();
        if (by.act === a) by.act = null;
        by.setPose("none");
        by.offset.set(0, 0, 0);
        this.report(a, foe, true);
        // Now that everybody can move again, whoever was hit cannot.
        for (const f of [by, foe]) {
          if (f.later && this.owns(f)) f.runner.stun = Math.max(f.runner.stun, f.later);
          f.later = 0;
        }
      }
    }
    // The next word does not wait for the pieces of the last one to come to rest.
    if (by.act?.spent && !playOf(by.act.word.recipe!).busy) {
      this.litter.push(by.act);
      this.report(by.act, foe, true);
      by.act = null;
      by.setPose("none");
    }
    if (by === this.me && this.waiting && !by.busy) {
      const next = this.waiting;
      this.waiting = null;
      if (this.speaking) this.shout(next);
    }
    if (by === this.me && !by.busy && this.s.hud.get().busy) this.s.hud.set({ busy: null });
    const next = !by.forging && !by.act && (this.live || by.queue[0]?.final) ? by.queue.shift() : undefined;
    if (next) by.open(next.shout, next);
  }

  private release(by: Fighter, foe: Fighter, a: Act): void {
    const recipe = a.word.recipe!, { side } = a.word.worth!;
    const copies = [...foe.boosts.decoys.keys()].filter((i) => foe.boosts.decoys[i]!.y > -9);
    a.fooled = copies.length ? (copies[dice(a.word.id, copies.length + 1) - 1] ?? -1) : -1;
    this.pick(by, foe, a);
    if (a.fixed) by.aim.copy(a.fixed);
    else by.aim.copy(this.quarry(foe, a)).addScaledVector(foe.runner.vel, foe.runner.rolling ? 0 : LEAD).setY(0);
    if (!a.fixed && foe.boosts.has("ghost") && recipe.atk !== "power") by.aim.add(new Vector3(Math.sin(dice(a.word.id, 7)) * 1.4, 0, Math.cos(dice(a.word.id, 7)) * 1.4));
    if (side === "boost") {
      a.step = performAttack(this.world(by, foe, a), a.weapon, recipe);
      return;
    }
    if (side !== "foe") {
      a.step = this.backfire(by, foe, a);
      return;
    }
    if (a.word.clash) {
      // The struggle has its own picture. This only waits for its end.
      const { at } = this.score.struggle ?? { at: 0 };
      a.weapon.root.visible = false;
      by.setPose("brace");
      a.step = () => !this.clash && (this.score.struggle?.at !== at || this.score.struggle.won !== undefined || this.line.now() > at + STRUGGLE.ms + 5000);
      return;
    }
    if (recipe.atk === "power" && !a.word.final) {
      if (reasonOf(recipe) === "halt") {
        a.weapon.root.visible = false;
        a.step = this.hush(by, recipe);
        return;
      }
      if (!isQuiet(recipe)) {
        a.live = true;
        a.step = playLive(this.world(by, foe, a), this.field(by, foe, a), a.weapon, recipe);
        return;
      }
    }
    a.step = performAttack(this.world(by, foe, a), a.weapon, recipe);
    const { lands, low } = playOf(recipe);
    if (!lands) return;
    const mark = this.s.marks.circle(this.reach(a), lands);
    const step = a.step;
    let left = lands;
    a.step = (dt) => {
      mark.place(by.aim.x, by.aim.z);
      // Always the same moment before it lands, so hands can learn it.
      if (left > GLINT && left - dt <= GLINT && foe === this.me && !a.word.final) this.glint(by);
      left -= dt;
      return step(dt);
    };
    if (foe === this.me && this.coached++ < 4) {
      this.s.hud.set({ escape: low ? "jump" : this.coached % 2 ? "roll" : "parry" });
      this.later(() => this.s.hud.set({ escape: null }), lands * 1000);
    }
  }

  private reach = (a: Act): number => playOf(a.word.recipe!).reach + (a.word.final ? 9 : 0);

  /** Where the hands of a fighter point. */
  private aimOf = (by: Fighter): Aim => (by === this.me ? this.mine : this.bot ? { at: by.eyes, on: AUTO } : this.track.aim);

  /** Follows the crosshair, or the rival while the camera is locked on. */
  private point(yaw: number): void {
    const { me, rival, s } = this;
    if (s.cam.locked || !this.live) {
      // The lens keeps all of them in the picture and does not tell who is real.
      rival.boosts.center(this.mine.at).setY(rival.runner.at.y + AIM * rival.boosts.size);
      this.mine.on = AUTO;
      me.eyes.copy(this.mine.at);
    } else {
      const sight = sightOf(s.cam, me.runner.at, rival.targets(), s.arena.cover), far = Math.hypot(sight.at.x - me.runner.at.x, sight.at.z - me.runner.at.z);
      this.mine.at.copy(sight.at);
      this.mine.on = sight.near;
      // A crosshair on the floor in front of the toes does not turn the body around.
      if (far > 2) me.eyes.copy(sight.at);
      else me.eyes.set(me.runner.at.x + Math.sin(yaw) * 6, me.runner.at.y + 1, me.runner.at.z + Math.cos(yaw) * 6);
    }
    if (this.bot || this.track.aim.on === AUTO) {
      if (this.bot) rival.eyes.copy(me.boosts.guess.at);
      else me.boosts.center(rival.eyes);
      rival.eyes.y = me.runner.at.y + AIM * me.boosts.size;
    } else rival.eyes.copy(this.track.aim.at);
  }

  /** Decides what a spoken attack goes for: whoever the crosshair is close to, or the place it points at. */
  private pick(by: Fighter, foe: Fighter, a: Act): void {
    const { at, on } = this.aimOf(by), recipe = a.word.recipe!;
    a.fixed = null;
    // The bot throws some words at where somebody stood. What streams out of its hands follows them, like everybody's.
    if (this.bot && by === this.rival && !a.step && a.word.worth!.side === "foe" && recipe.atk !== "power" && !a.word.final && playOf(recipe).lands && Math.random() < this.bot.temper.sloppy) a.fixed = foe.boosts.guess.at.clone().setY(0);
    if (on === AUTO || recipe.atk === "power" || a.word.final || a.word.worth!.side !== "foe") return;
    if (on >= 0) a.fooled = Math.min(on, foe.boosts.decoys.length) - 1;
    // Nobody leaps across the whole ring.
    else a.fixed = at.clone().sub(by.runner.at).setY(0).clampLength(1.5, playOf(recipe).busy && playOf(recipe).lands ? 8 : 24).add(by.runner.at).setY(0);
  }

  /** Where an attack wants to go: to the rival, or to a copy that looks just like them. */
  private quarry = (foe: Fighter, a: Act): Vector3 => {
    const copy = foe.boosts.decoys[a.fooled];
    return copy && copy.y > -9 ? copy : foe.runner.at;
  };
  /** Copies that stand where something hits turn into smoke. */
  private popCopies(foe: Fighter, spot: Vector3, reach: number): void {
    foe.boosts.decoys.forEach((d, i) => {
      const at = d.clone();
      if (Math.hypot(at.x - spot.x, at.z - spot.z) < reach && foe.boosts.pop(i)) this.s.popups.add("Wrong one", at.setY(at.y + 2.5), P.teal, 0.5, 1.2, 1);
    });
  }

  private glint(by: Fighter): void {
    const at = by.hero.rig.get("hood").getWorldPosition(new Vector3()).add(new Vector3(0, 0.35, 0));
    this.s.particles.burst({ at, bit: "snowflake", count: 1, color: "#ffffff", speed: 0.01, size: 1.5, gravity: 0, life: 0.22 });
    this.s.sound.tink();
  }

  /** How a big attack finds its target in a running fight, and what happens where it lands. */
  private field(by: Fighter, foe: Fighter, a: Act): Field {
    const { marks, hud } = this.s;
    return {
      chance: (n) => ((dice(a.word.id, 1000) + n * 37) % 100) / 100,
      aim: (out) => {
        const { at, on } = this.aimOf(by);
        // A crosshair on the open floor means that place. Everybody else gets a guess at where they are running.
        if (on === -1) out.copy(at);
        else out.copy(on > 0 ? (foe.boosts.decoys[on - 1] ?? foe.runner.at) : this.quarry(foe, a)).addScaledVector(foe.runner.vel, foe.runner.rolling ? 0 : 0.32);
        if (foe.boosts.has("ghost")) out.add(new Vector3(Math.sin(dice(a.word.id, 7)) * 1.8, 0, Math.cos(dice(a.word.id, 7)) * 1.8));
        return out.setY(0).clampLength(0, RING);
      },
      prey: () => foe.runner.at,
      warn: (zone, seconds) => {
        a.zones.push({ zone, left: seconds });
        by.aim.set(zone.x, 0, zone.z);
        if (zone.way === undefined) marks.circle(zone.r, seconds).place(zone.x, zone.z);
        else {
          by.aim.add(new Vector3(Math.sin(zone.way), 0, Math.cos(zone.way)).multiplyScalar(zone.long! / 2));
          marks.lane(zone.r * 2, 0, zone.long!, seconds).place(zone.x, zone.z, zone.way);
        }
        if (foe !== this.me) return;
        this.later(() => this.live && this.s.sound.tink(), Math.max(0, seconds - GLINT) * 1000);
        if (this.warned++ > 9) return;
        hud.set({ escape: zone.low ? "jump" : "red" });
        this.later(() => hud.set({ escape: null }), seconds * 1000);
      },
      land: (share, zone, at, last) => this.impact(by, foe, a, share, zone, at, last),
      plant: (seconds) => {
        if (this.owns(by)) by.runner.stun = Math.max(by.runner.stun, seconds);
      },
      pull: (to, speed, dt) => {
        const { at } = foe.runner, x = to.x - at.x, z = to.z - at.z, far = Math.hypot(x, z);
        if (!this.owns(foe) || far < 0.3 || far > 8 || foe.runner.untouchable || foe === this.stoppedOne) return;
        at.x += (x / far) * speed * dt;
        at.z += (z / far) * speed * dt;
      },
    };
  }
  private warned = 0;
  private get stoppedOne(): Fighter | null {
    const { halt } = this.score;
    return halt && halted(halt, 1 - halt.by, this.line.now()) ? this.of(1 - halt.by) : null;
  }

  /** One part of a big attack comes down on its mark. Whoever is not there is not hurt. */
  private impact(by: Fighter, foe: Fighter, a: Act, share: number, zone: Zone, at: Vector3, last: boolean): void {
    const recipe = a.word.recipe!, here = foe.runner.at, { s } = this;
    if (last) a.spent = true;
    if (a.dud || a.word.round !== this.score.round || !this.live) return;
    const tone = ELEMENT_COLOR[recipe.el]!, over = (text: string, color: string, size = 0.46) => s.popups.add(text, foe.base(new Vector3()).setY(here.y + 2.5), color, size, 1.1, 1);
    s.arena.pop(at.x, at.y + 0.6, at.z + 1, tone, 30);
    foe.boosts.decoys.forEach((d, i) => {
      const spot = d.clone();
      if (d.y > -9 && inZone(zone, spot) && foe.boosts.pop(i)) s.popups.add("Wrong one", spot.setY(spot.y + 2.5), P.teal, 0.5, 1.2, 1);
    });
    const inside = inZone(zone, here, foe.boosts.wide * 0.5), jumped = zone.low === true && here.y > 0.7;
    if (!inside || jumped || foe.runner.untouchable) {
      // Waiting for the last moment pays more than running away early.
      if (inside && (jumped || foe.runner.sharp) && !a.slick) {
        a.slick = true;
        if (this.owns(foe)) {
          void this.line.outplay(a.word.id, "dodge");
          this.perfect(foe);
        }
      } else if (last && !a.struck) {
        over(a.fooled >= 0 ? "Missed" : "Dodged", P.teal, 0.5);
        s.sound.cheer(0.6);
      }
      if (last) this.report(a, foe, true);
      return;
    }
    if (foe.shield > 0) {
      foe.shield = 0;
      s.sound.heal();
      return void over("Blocked", P.tooth, 0.5);
    }
    // Nobody slaps a meteor back. Arms up at the right moment still take half of it.
    const held = foe.parrying > 0 || foe.boosts.has("mirror"), amount = a.word.worth!.amount * this.share(foe, recipe), first = !a.struck, part = share * (held ? 0.5 : 1);
    a.struck = true;
    if (!this.owns(foe)) this.witness?.saw(a.word.id, part, (p) => inZone(zone, p, foe.boosts.wide * 0.5));
    if (held) over("Held", P.tooth, 0.5);
    s.freeze(share > 0.3 ? 0.08 : 0.03);
    s.particles.impact(foe.base(new Vector3()).add(new Vector3(0, 1.1, 0)), 1 + share * 1.6, tone);
    s.sound.hit(recipe.mat, 0.6 + share * 0.6);
    s.cam.shake(0.2 + share * 0.5);
    this.hurt(foe, new Vector3(zone.x, 0, zone.z), part * amount, share > 0.2, recipe, first ? 1 : 0);
    if (!this.owns(foe)) return;
    a.share = Math.min(1, a.share + part);
    this.number(foe, -part * amount);
    this.toll(by, foe, part * amount, recipe);
    if (foe === this.me) this.ache(part * amount);
    this.report(a, foe, last);
  }

  private world(by: Fighter, foe: Fighter, a: Act): ActWorld {
    const { s } = this, recipe = a.word.recipe!, alone = recipe.atk === "power";
    const aimAt = (out: Vector3) => out.set(by.aim.x, AIM + (this.close(by, foe) ? foe.runner.at.y : 0), by.aim.z);
    return {
      root: alone ? s.weapons : by.stage, particles: alone ? s.particles : by.boosts.particles, sound: s.sound, cam: s.cam, camera: s.stage.camera, cinema: s.stage.cinema, big: 0.35, boost: a.word.final ? 1.7 : HELD,
      hold: by.hold, heroBase: by.base, heroOffset: by.offset, heroPose: (p) => by.setPose(p), joint: (name) => by.hero.rig.get(name),
      bossAim: aimAt, foot: (out) => out.copy(by.aim).setY(0),
      facing: (out) => {
        out.set(by.runner.at.x - by.aim.x, 0, by.runner.at.z - by.aim.z);
        return out.lengthSq() < 0.01 ? out.set(0, 0, 1) : out.normalize();
      },
      strike: (share, at, last) => this.strike(by, foe, a, share, at, last),
      guard: () => {
        if (recipe.boost) return this.empower(by, a);
        by.shield = statsFor(a.word.recipe!).shield;
        a.share = 1;
        this.report(a, by, true);
        if (this.owns(by)) this.number(by, a.word.worth!.heals);
      },
      veil: () => (s.arena.veil = 2), clear() {}, stays: isDomain(recipe) && !a.word.final && this.live,
      pin: (seconds) => {
        if (this.owns(foe)) foe.runner.stun = Math.max(foe.runner.stun, seconds);
      },
      impact: s.impact, flash: s.flash, rays: s.rays,
      keepFrame: () => s.stage.keepFrame(),
      stageAt: (at, out) => void s.stage.onScreen(at, out),
      title: (kind, big, small, tone) => s.hud.set({ cut: { id: this.ids(), kind, big, small, tone, ...(by === this.me ? {} : { face: this.faces.rival }) } }),
      shoot: (shot) => s.cam.play(inside(shot)),
      release: () => {
        s.cam.release();
        s.hud.set({ cut: null });
      },
      squash: (k) => foe.hero.root.scale.set(1 + k * 0.35, 1 - k * 0.55, 1 + k * 0.35).multiplyScalar(1.12 * foe.boosts.size),
      toss: (to, turn) => {
        if (this.live && this.close(by, foe) && !foe.runner.untouchable) foe.toss(to, turn);
      },
      double: (skin) => {
        const copy = cloneBody(by.hero.root) as Group;
        copy.traverse((o: Object3D) => {
          if (o instanceof Mesh && (o.material as Material).type === "MeshStandardMaterial") o.material = skin;
        });
        return copy;
      },
    };
  }

  /** The word went into the body. The server starts the same clock when it hears about it. */
  private empower(by: Fighter, a: Act): void {
    if (a.word.final) return this.finish(null);
    if (a.word.round !== this.score.round || !this.live) return;
    const { seconds = 0, heals } = a.word.worth!;
    by.boosts.give(a.word.recipe!, seconds);
    if (a.word.recipe!.boost === "fly") this.brawl.soar(a.word);
    if (a.word.recipe!.boost === "blink" && this.owns(by)) this.teleport(by, by === this.me ? this.rival : this.me);
    by.paint(BOOST[a.word.recipe!.boost!].color, 0.3);
    a.share = 1;
    if (this.owns(by) && heals) this.number(by, heals);
    this.report(a, by, true);
  }

  /** Behind the rival, or behind whoever looks like them. A crosshair on the open floor means that place instead. */
  private teleport(by: Fighter, foe: Fighter): void {
    const { at, on } = this.aimOf(by), from = by.runner.at, to = new Vector3();
    if (on === -1) to.copy(at).sub(from).setY(0).clampLength(0, 12).add(from);
    else {
      const near = foe.boosts.bodies.reduce((a, b) => (b.distanceTo(from) < a.distanceTo(from) ? b : a)), prey = on === AUTO ? near : (foe.boosts.decoys[on - 1] ?? foe.runner.at);
      to.subVectors(prey, from).setY(0);
      if (to.lengthSq() < 0.01) to.set(0, 0, 1);
      to.setLength(BEHIND).add(prey);
      // With the rival against the fence there is no room behind them.
      if (Math.hypot(to.x, to.z) > RING) to.sub(prey).applyAxisAngle(new Vector3(0, 1, 0), Math.PI / 2).add(prey);
    }
    const { middle } = foe.boosts, yaw = Math.atan2(middle.x - to.x, middle.z - to.z);
    by.runner.warp(to.setY(0), yaw);
    if (by === this.me) {
      this.s.cam.cut(yaw);
      this.s.hud.set({ edge: true });
    }
    this.s.sound.whoosh(0.9);
  }

  /** Is the rival still near the place this attack is going to? */
  private close(by: Fighter, foe: Fighter): boolean {
    return Math.hypot(foe.runner.at.x - by.aim.x, foe.runner.at.z - by.aim.z) < 1.2;
  }

  /* ---------------- hitting ---------------- */

  private strike(by: Fighter, foe: Fighter, a: Act, share: number, at: Vector3, last: boolean): void {
    const recipe = a.word.recipe!, worth = a.word.worth!, { final } = a.word;
    if (last) a.spent = true;
    // A shield as the last word hits nobody, but the show has to go on.
    if (final && last && recipe.atk === "guard") return this.finish(null);
    if (recipe.atk === "guard" || a.dud || (isQuiet(recipe) && !final)) return;
    const heavy = Math.min(1.4, worth.amount / 20) * (share < 0.5 ? 0.5 : 1) * (final ? 1.6 : 1);
    const spot = recipe.atk === "shoot" ? at : by.aim;
    const here = foe.runner.at;
    if (!a.dud) this.popCopies(foe, spot, this.reach(a));
    const near = Math.hypot(here.x - spot.x, here.z - spot.z) < this.reach(a) + foe.boosts.wide;
    const { low, high = 99 } = playOf(recipe), fair = recipe.atk !== "power" && !final;
    const slipped = fair && (foe.runner.untouchable || here.y > (low ? 0.75 : high));
    const back = fair && near && !slipped && (a.parried || foe.parrying > 0 || foe.boosts.has("mirror"));
    const hit = near && !slipped && !back;
    const tone = hit ? ELEMENT_COLOR[recipe.el]! : P.dull;

    const lens = new Vector3().subVectors(this.s.stage.camera.position, at).normalize();
    this.s.particles.impact(at.clone().addScaledVector(lens, 0.5), recipe.move ? (hit ? (share < 0.3 ? 0.42 : 0.7 + heavy * 0.5) : 0.4) : hit ? 1 + heavy * 1.8 : 0.8, recipe.el === "none" ? P.tooth : tone);
    if (!recipe.move) this.s.particles.element(recipe.el, at, Math.round(3 + heavy * 6), 0.7 + heavy * 0.3);
    if (share > 0.4 && !recipe.move) this.s.particles.burst({ at, bit: "puff", count: Math.round(1 + heavy * 3), color: [P.tooth, P.dust], speed: 4 + heavy * 3, size: 0.28 + heavy * 0.24, gravity: 0, drag: 4, grow: 1.3, life: 0.45 });
    if (recipe.parts.length && share > 0.4) this.s.particles.burst({ at, bit: "shard", count: 8, color: recipe.parts.map((p) => p.color), speed: 10, size: 0.3, gravity: 22, life: 0.9 });
    this.s.arena.pop(at.x, at.y + 0.6, at.z + 1, ELEMENT_COLOR[recipe.el]!, recipe.move ? (share < 0.3 ? 2 : 5 + heavy * 6) : 24 + heavy * 40);
    this.s.sound.hit(recipe.mat, 0.35 + heavy * 0.6);
    this.s.cam.shake((foe === this.me ? 0.22 : 0.12) + (hit ? heavy * 0.35 : 0));

    if (final) {
      if (last) this.finish(at.clone(), ELEMENT_COLOR[recipe.el]!);
      return;
    }
    if (a.word.round !== this.score.round || !this.live) return;
    if (back) {
      if (!a.parried && this.owns(foe)) {
        this.report(a, foe, true);
        void this.line.outplay(a.word.id, "parry");
        this.riposte(by, foe, a.word, a);
      }
      a.parried = true;
    } else if (!hit) {
      if (near && slipped && foe.runner.sharp && !a.missed && a.share === 0 && this.owns(foe)) {
        // The rest of a long attack goes past as well.
        a.missed = a.parried = true;
        void this.line.outplay(a.word.id, "dodge");
        this.perfect(foe);
      }
      else if (a.fooled >= 0) a.missed = true;
      if (!a.missed && (last || share > 0.4)) {
        a.missed = true;
        this.s.popups.add(slipped && near ? "Dodged" : "Missed", foe.base(new Vector3()).setY(here.y + 2.5), P.teal, 0.44, 1.1, 1);
        if (foe === this.me) this.s.sound.cheer(0.3);
      }
      if (last) this.report(a, foe, true);
    } else if (foe.shield > 0) {
      foe.shield = 0;
      a.missed = true;
      this.s.popups.add("Blocked", foe.base(new Vector3()).setY(2.5), P.tooth, 0.5, 1.1, 1);
      this.s.sound.heal();
    } else {
      this.s.freeze(share < 0.4 ? 0.02 : 0.04 + heavy * 0.05);
      const amount = worth.amount * this.share(foe, recipe), first = !a.struck;
      a.struck = true;
      this.hurt(foe, by.runner.at, share * amount, share > 0.35, recipe, first ? 1 : 0);
      if (this.owns(foe)) {
        const part = share;
        a.share = Math.min(1, a.share + part);
        this.number(foe, -part * amount);
        this.toll(by, foe, part * amount, recipe);
        if (foe === this.me) this.ache(part * amount);
        this.report(a, foe, last);
      } else this.witness?.saw(a.word.id, share, (p) => Math.hypot(p.x - spot.x, p.z - spot.z) < this.reach(a) + foe.boosts.wide);
    }
  }

  /** What a hit does to whoever dealt it: thorns take, vampire teeth give. The server counts, this only shows it. */
  private toll = (by: Fighter, foe: Fighter, amount: number, recipe: Recipe): void => {
    const after = afterOf(recipe), change = amount * (by.boosts.drinks - foe.boosts.stings + (after?.feeds ?? 0) - (after?.self ?? 0));
    if (Math.abs(change) < 1) return;
    this.number(by, change);
    const [from, to] = change > 0 ? [foe, by] : [by, foe], way = to.base(new Vector3()).sub(from.base(new Vector3()));
    this.s.particles.burst({ at: from.base(new Vector3()).add(new Vector3(0, 1.2, 0)), bit: change > 0 ? "drop" : "star", count: 6, color: change > 0 ? "#ff2f56" : "#a6e22e", speed: 1, toward: way.multiplyScalar(3), spread: 0.8, size: 0.24, gravity: 0, life: 0.4 });
  };

  /** Rolled in the very last moment. Breath comes back and the next word hits harder. */
  private perfect = (foe: Fighter): void => {
    const at = foe.base(new Vector3());
    this.s.popups.add("Perfect dodge", at.clone().setY(at.y + 2.6), P.bulb, 0.56, 1.3, 1);
    this.s.particles.ring(at.clone().setY(at.y + 0.08), 3, P.bulb, 0.4);
    this.s.particles.burst({ at: at.setY(at.y + 1), bit: "star", count: 12, color: [P.bulb, P.tooth], speed: 9, size: 0.36, gravity: 4, life: 0.4 });
    this.s.sound.ready();
    // With a person on the other side the clock belongs to both, so only practice slows down.
    if (this.bot) this.s.slowDown(0.35, 0.4);
    if (foe !== this.me) return;
    this.s.breathe(0.5);
    this.s.hud.set({ edge: true });
    this.s.arena.crowd.cheer(0.7);
    this.s.sound.cheer(0.8);
  };

  /** The attack turns around in the arms of `foe` and goes home. */
  private riposte(by: Fighter, foe: Fighter, word: Word, a: Act | null): void {
    if (a) a.parried = a.missed = true;
    const recipe = word.recipe!, amount = word.worth!.amount * RIPOSTE, tint = recipe.el === "none" ? "#ffe2b0" : ELEMENT_COLOR[recipe.el]!;
    foe.boosts.end("mirror");
    foe.parried();
    foe.hero.rig.play(heroClips.parry);
    const from = foe.base(new Vector3()).add(new Vector3(0, 1.2, 0));
    this.s.popups.add("Parried", from.clone().setY(from.y + 1.4), P.tooth, 0.62, 1.3, 1);
    this.s.particles.impact(from, 1.5, P.tooth);
    this.s.particles.ring(from, 2.4, tint, 0.3, this.s.stage.camera.quaternion);
    this.s.particles.burst({ at: from, bit: "star", count: 16, color: ["#ffffff", tint], speed: 13, size: 0.42, gravity: 8, life: 0.4 });
    this.s.sound.tink();
    this.s.sound.hit("metal", 1);
    this.s.freeze(0.1);
    this.s.cam.shake(0.25);
    if (foe === this.me) {
      this.s.breathe(0.35);
      this.s.arena.crowd.cheer(0.9);
      this.s.sound.cheer(1);
    }
    const ball = glow("orb", tint, 0.5);
    this.s.weapons.add(ball);
    let t = 0;
    const cancel = () => {
      ball.removeFromParent();
      ball.geometry.dispose();
      ball.material.dispose();
    };
    const to = new Vector3();
    const step = (dt: number) => {
      t += dt;
      const k = Math.min(1, t / 0.24);
      by.base(to).setY(by.runner.at.y + 1.1);
      ball.position.lerpVectors(from, to, k);
      this.s.particles.burst({ at: ball.position, bit: "star", count: 2, color: ["#ffffff", tint], speed: 3, size: 0.3, gravity: 0, life: 0.25 });
      if (k < 1) return false;
      cancel();
      if (!this.live) return true;
      this.s.particles.impact(to, 1.1, tint);
      this.s.sound.hit(recipe.mat, 0.8);
      this.hurt(by, foe.runner.at, amount, true, recipe, 0);
      this.number(by, -amount);
      return true;
    };
    this.returns.push({ step, cancel });
  }

  /** The part of an attack that gets through to somebody. The server uses the same rules. */
  private share = (foe: Fighter, recipe: Recipe): number => bite(recipe, foe.boosts.kinds, foe.ails) * (this.realm(foe) ? REALM.takes : 1);

  /** The domain of a fighter, while it stands. */
  private realm = (f: Fighter): Realm | null => {
    const { realm } = this.score.players[f.seat]!;
    return stands(realm, this.line.now()) ? realm : null;
  };

  /** The body's side of a hit. The server does the counting. `after` is how much of its special effect comes with it: 1 for the first hit of a word, less for things in the hand. */
  private hurt = (who: Fighter, from: Vector3, amount: number, hard: boolean, recipe: Recipe, after = 0.3): void => {
    const { el, move } = recipe, effect = afterOf(recipe), frozen = el === "ice" && has(who.ails, "wet") && after === 1;
    for (const m of who.hero.skin) m.matter.uFlash.value = Math.max(m.matter.uFlash.value, hard ? 0.7 : amount < 4 ? 0.22 : 0.5);
    if (hard) who.hero.rig.play(heroClips.hurt);
    if (this.owns(who) && !this.locked) {
      who.runner.stun = Math.max(who.runner.stun, hard ? 0.34 : 0.08);
      const play = move && PLAYS[move];
      who.runner.knock(from, hard || (effect?.push && after === 1) ? (6 + amount * 0.3) * (play?.push ?? 1) * (after === 1 ? (effect?.push ?? 1) : 1) : 2);
      const lift = Math.max(hard ? (play?.lift ?? 0) : 0, after === 1 ? (effect?.lift ?? 0) : 0);
      if (lift) who.runner.launch(lift);
      if (after) who.runner.stun = Math.max(who.runner.stun, frozen ? 1.3 : (effect?.stun ?? 0) * after);
    } else if (this.owns(who) && after) who.later = Math.max(who.later, frozen ? 1.6 : (effect?.stun ?? 0));
    // On the other screen it waits for the news, because they may have dodged.
    if (after === 1 && this.owns(who)) this.label(who, recipe);
    const tint = ({ ice: "#a5ecff", electric: "#ffe14a", fire: "#ff7a1f", poison: "#a6e22e", sticky: "#ffb52e", water: "#3fa9ff", dark: "#7a4dff", magic: "#ff6bf0" } as Record<string, string>)[el];
    if (tint) who.paint(tint, 1.4);
    this.s.sound.hurt();
    if (who === this.me) this.s.pain(hard ? 0.75 : 0.4);
  };

  /** Names what the first hit of a word does to a body. */
  private label(who: Fighter, recipe: Recipe): void {
    const effect = afterOf(recipe), at = who.base(new Vector3()), combo = comboOf(recipe, who.ails);
    if (who === this.rival && (combo || effect)) this.ring.hush(1100);
    if (combo) {
      this.s.popups.add(combo.title, at.setY(at.y + 2.9), combo.color, 0.74, 1.7, 1);
      this.s.particles.ring(at.setY(at.y - 1.7), 4.2, combo.color, 0.5, this.s.stage.camera.quaternion);
      this.s.particles.burst({ at, bit: "star", count: 18, color: [combo.color, "#ffffff"], speed: 14, size: 0.4, gravity: 12, life: 0.55 });
      this.s.arena.crowd.cheer(0.8);
    } else if (effect) this.s.popups.add(has(who.ails, "wet") && recipe.el === "ice" ? "Frozen solid" : effect.title, at.setY(at.y + 2.7), effect.color, 0.5, 1.4, 1);
  }

  /** Shows the loss at once. The server's number replaces it as soon as every report has been counted. */
  private ache = (amount: number): void => {
    const lost = amount + this.crumbs, whole = Math.round(lost);
    // Bullets take fractions. What is rounded away now is added to the next one.
    this.crumbs = lost - whole;
    this.s.hud.set({ hp: Math.max(0, this.s.hud.get().hp - whole) });
  };
  private crumbs = 0;

  /** Is there a hit on me that the server has not counted yet? */
  private get owing(): boolean {
    const a = this.rival.act;
    return this.pending > 0 || this.brawl.owing || (a !== null && a.share > a.told);
  }

  private count = 0;
  private number = (who: Fighter, change: number): void => {
    const n = Math.round(change);
    if (!n) return;
    const at = who.base(new Vector3());
    at.set(at.x + Math.sin(++this.count * 2.4) * 0.7, at.y + 2.2 + Math.cos(this.count * 2.4) * 0.35, at.z);
    this.s.popups.add(n > 0 ? `+${n}` : String(-n), at, n > 0 ? "#7df0a8" : who === this.me ? P.lip : P.bulb, 0.42 + Math.min(0.4, Math.abs(n) / 60));
  };

  /** Tells the server how much of a word has arrived, a few times at most. The first bit goes at once, because the other one waits for it to see that they hit. */
  private report(a: Act, victim: Fighter, last: boolean): void {
    if (!this.owns(victim) || a.share <= a.told || (!last && a.told > 0 && a.share - a.told < 0.3)) return;
    a.told = a.share;
    a.quiet = 0;
    this.counted(this.line.land(a.word.id, a.share, this.brawl.spot(victim)));
  }

  /** My health bar waits for the server as long as reports are on their way. */
  private counted = (told: Promise<void>): void => {
    const { round } = this.score;
    this.pending++;
    void told.then(() => {
      this.pending--;
      if (!this.disposed && !this.owing && round === this.score.round) this.s.hud.set({ hp: this.score.players[this.score.seat]!.hp });
    });
  };

  /** A word that was no attack floats over as a present, or turns around and lands on the speaker. */
  private backfire(by: Fighter, foe: Fighter, a: Act): (dt: number) => boolean {
    const { side, feeds, stings } = a.word.worth!;
    const { root } = a.weapon, from = root.position.clone(), size = root.scale.x, target = side === "gift" ? foe : by;
    let t = 0;
    const to = new Vector3();
    a.weapon.carry = undefined;
    this.s.sound.buzz();
    return (dt) => {
      t += dt;
      const k = Math.min(1, t / 0.75);
      root.position.lerpVectors(from, target.base(to).setY(target.runner.at.y + 1.3), k * k);
      root.position.y += Math.sin(k * Math.PI) * 2.2;
      root.rotation.y += dt * 8;
      root.scale.setScalar(size * (1 - k * 0.45));
      if (k < 1) return false;
      if (a.word.final) {
        this.finish(null);
        return true;
      }
      const at = target.base(new Vector3()).setY(1.2);
      if (side === "gift") {
        this.s.sound.heal();
        this.s.particles.element("light", at, 14, 1);
        this.s.particles.ring(at.setY(0.06), 4, P.bulb, 0.6);
        target.paint("#ffd98a", 1.6);
        target.hero.rig.play(heroClips.cheer);
      } else this.hurt(target, foe.runner.at, stings, true, a.word.recipe!);
      if (this.owns(target)) {
        a.share = 1;
        this.number(target, side === "gift" ? feeds : -stings);
        this.report(a, target, true);
      }
      return true;
    };
  }

  /* ---------------- afterwards ---------------- */

  get loser(): Fighter {
    return this.of(1 - (this.score.winner ?? 0));
  }

  /** Both on their feet again, for the result card. */
  podium(): void {
    const { loser } = this, winner = this.other(loser);
    winner.corner();
    loser.corner();
    this.s.hud.set({ phase: "intro" });
    this.recap(winner);
  }

  private recap(champion: Fighter): void {
    this.s.hud.set({ phase: "recap", timeLeft: null });
    const c = champion.runner.at;
    // Winners look at the loser, so the lens stands between the two.
    const front = this.other(champion).runner.at.clone().sub(c).setY(0).normalize(), side = new Vector3(front.z, 0, -front.x);
    const spot = (out: number, y: number) => c.clone().addScaledVector(front, 3.8).addScaledVector(side, out).setY(y);
    this.s.cam.play({ from: spot(-2.2, 1.5), to: spot(2.2, 1.9), look: c.clone().setY(1.1), fov: 42, time: 14, hold: true });
  }

  /** Whoever the picture is about right now. */
  focus(out: Vector3): Vector3 {
    const f = this.rival.staged || this.rival.act?.step ? this.me : this.rival;
    return f.boosts.center(out).setY(f.runner.at.y + AIM);
  }

  dispose(): void {
    for (const a of this.litter) a.weapon.dispose();
    this.litter = [];
    for (const r of this.returns) r.cancel?.();
    this.returns = [];
    this.disposed = true;
    if (this.timers) for (const timer of this.timers) clearTimeout(timer);
    this.timers?.clear();
    this.calm();
    this.clash?.view.end();
    this.clash = null;
    this.turf.clear();
    for (const f of [this.me, this.rival]) f.boosts.clear();
    this.brawl.clear();
    this.me.drop();
    this.rival.drop();
    this.s.stage.scene.remove(this.rival.hero.root);
    freeOutfit(this.rival.hero);
    this.ring.dispose();
    this.me.runner.edge = EDGE;
    this.s.cam.snug = false;
    this.s.hud.set({ duel: null, struggle: null, stopped: null, ails: [], rivalAils: [] });
  }
}
