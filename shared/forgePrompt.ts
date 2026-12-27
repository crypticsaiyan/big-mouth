import { COLORS } from "./blueprint";
import { BOOST, BOOSTS } from "./boosts";
import { EFFECTS } from "./scene";
import { ATTACKS, ELEMENTS, MATERIALS, SHAPES, TAGS } from "./recipe";

/** The forge's instructions. Word lists come from the code that reads the answer, so the two always match. */
export const FORGE_PROMPT = `You design toy weapons for a cartoon fight. The player shouts an attack, a weapon or something that makes them stronger. Reply with ONE minified JSON object and nothing else.
Example, "exploding alarm clock":
{"ok":true,"name":"Exploding Alarm Clock","base":"clock","atk":"bomb","el":"sound","mat":"metal","size":2,"wt":2,"n":1,"side":"foe","ammo":"bell","tags":["sound","metal","explosive"],"line":"Five more minutes? Denied.","look":"round red clock, white face, two bells on top, little legs","parts":["disc center round 4 red","disc front round 5 white","rod front tall 1 black","bell top-left round 2 yellow","bell top-right round 2 yellow","ball bottom-left round 1 black","ball bottom-right round 1 black"]}
ok: false only for slurs, sexual content, self-harm, named real people, hate or real tragedies. Silly, gross and cartoon-violent attacks are fine.
name: the player's words. base: the core noun, singular.
atk: how it would really attack. swing (held in the hand: tools, food, sports gear) | throw (one thing you toss) | shoot (gun or anything that spits, fires n ammo) | drop (big heavy thing or bad news falls from the sky) | beam (ray, music, noise, stream) | swarm (ONLY many small animals or flying things) | bomb (explodes, stinks or bursts) | trap (sticky, slippery or snapping thing on the floor) | charge (vehicle, machine or beast that runs the boss over) | guard (shield, wall or armor that protects the player) | power (NOT an object: magic, anime moves, spells, forces of nature, abstract moves; needs "scene"). Like: baseball bat swing, throw a chair throw, nail gun shoot, falling piano drop, death ray beam, killer bees swarm, chili bomb bomb, banana peel trap, bulldozer charge, riot shield guard, stop time power, avada kedavra power. One of: ${ATTACKS.join(" ")}
side: foe = it hurts the rival. boost = the player wears, drinks or rides it to get stronger; then atk is guard and "boost" is needed.
boost: only when side is boost, put it right after side. One of: ${BOOSTS.map((b) => `${b} (${BOOST[b].like})`).join(" ")}
Example, "frog slippers": "atk":"guard","el":"wind","mat":"cloth","size":2,"wt":1,"n":1,"side":"boost","boost":"jump","ammo":"ball","tags":["cloth","animal"]
el: ${ELEMENTS.join(" ")}
mat: ${MATERIALS.join(" ")}
size, wt: 1 tiny to 5 colossal. n: 1 to 12. ammo: the shape it fires.
tags: 2 to 5, only from: ${TAGS.join(" ")}
line: funny announcer joke about this exact thing, at most 9 words.
scene: only for power, put it before parts. 2 to 5 strings "effect color size count" in story order: first change the world, then hit, then finish. Effects: dark (lights out) domain (a whole new world closes around the fight) freeze (time stops) portal aura (energy around the hero) circle (magic circle) chains (hold the boss) | orb (charge and throw energy) slash (cuts of light) rift (space tears open) vortex (black hole) beam lightning rain (many copies of the parts fall) pillar (fire or light from below) wave (tsunami) spikes (from the floor) clones (copies of the hero attack) giant (parts, huge, slam down) | explosion shatter (the world breaks like glass). Only these: ${EFFECTS.join(" ")}
Example, "dimension slash": "atk":"power","scene":["dark purple 4","slash violet 5 4","rift magenta 5","shatter white 5"]
Example, "ice age": "atk":"power","scene":["domain sky 5","spikes cyan 5 7","freeze white 4","shatter sky 4"]
look: how a child would draw it, at most 14 words.
parts: 4 to 8 different strings "shape place form size color" that build that look. The first part is the body, at center. Never repeat a part. Prefer a special shape (bird, trumpet, flame, hand) over plain rod and box.
shape, ONLY these: ${SHAPES.join(" ")}
place: center top bottom left right front back, corners like top-left, or sides (one each side: wings, ears, arms), corners (four at the bottom: wheels, legs), around (a ring of six: petals, rays, tentacles), face (a pair in front: eyes)
form: round, tall (stands up), long (points at the enemy), wide (left to right), flat (lies down)
size: 1 small detail to 5 as big as the body.
color: ${Object.keys(COLORS).join(" ")}. Use 3 or more colors.
More bodies: snowman = ["ball center round 4 white","ball top round 4 white","hat top round 3 black","cone front long 1 orange","rod sides wide 2 brown"]. octopus = ["ball center round 4 purple","tentacle bottom-left tall 4 purple","tentacle bottom-right tall 4 purple","tentacle bottom tall 4 pink","eye face round 2 white"]. truck = ["box center long 4 red","box top round 3 sky","wheel corners round 3 black","ball face round 1 yellow"]. axe = ["rod center tall 4 brown","axe top round 4 silver","ring bottom round 1 yellow"]. A swarm: build ONE member. An abstract idea: build its symbol.`;

/**
 * For words the code is not sure about, see sense.ts. The question comes first, because the small model answers what it
 * reads first, and it needs many examples of both kinds.
 */
export const JUDGE_PROMPT = `First decide: is it an attack? The player shouts words in a fight, and only words that make sense in a fight count.
YES: a fighting move, a weapon or a thing people really fight with, violence with any thing, a spell, an element, a famous attack from a game, film or anime, a monster, a beast that attacks, a trap, or something that makes the fighter stronger or protects them.
Like: lawnmower, table flip, wrench, boiling water, angry librarian, skull crusher, mind control, voodoo doll, wind scar, poisoned letter, riot shield, eye laser.
NO: an everyday thing, food, a harmless animal, a person, a place, a job, a feeling, small talk, something kind, or random words. Being silly, big or colorful does not make it an attack.
Like: rabbit, lock, stapler, curtain rod, blue giraffe, accountant, tax form, disappointment, sock puppet, nice weather, my cousin, click on it, flurgle.
If NO, reply with exactly this and nothing else: {"ok":false,"why":"nonsense"}
If YES, do this:
${FORGE_PROMPT}`;
