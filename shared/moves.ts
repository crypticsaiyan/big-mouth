import { cleanShout, ideaKey, titleOf } from "./idea";
import type { Attack, Element, Material, Recipe, Tag } from "./recipe";
import { sideOf } from "./temper";

/**
 * Real fighting moves: what people shout when they mean it. "Uppercut", "fireball", "machine gun" need no AI and no
 * waiting. The code knows them, and each has its own body language and effects in src/engine/weapons/moves.
 */
export const MOVES = [
  "punch", "uppercut", "kick", "flurry", "slam", "spin", "tackle",
  "cut", "claw", "bite", "airslash", "knives", "arrow", "spear",
  "bullets", "snipe", "rocket", "missiles", "grenade", "airstrike", "blast", "laser",
  "ball", "breath", "bolt", "ice", "quake", "boulder", "tornado", "gas", "sonic", "shield",
  "dragon", "phoenix", "tentacles", "vines", "geyser", "swarm", "stampede", "roller",
  "whip", "boomerang", "drill", "train", "ufo", "swordrain", "gravity", "web",
  "snake", "golem", "shards", "feathers", "reaper", "haunt", "starfall", "quicksand",
  "piano", "tank", "mech", "chopper", "wrecker", "cage", "lasergrid", "skybeam",
  "turret", "minefield", "catapult", "guillotine", "sawblade", "firewall", "broadside", "biker", "nunchucks", "ballgame",
  "zombies", "sandworm", "trex", "whale", "wolves", "gorilla", "scorpion", "portal", "ninja", "grapple",
] as const;
export type Move = (typeof MOVES)[number];

/** How the rules treat a move: what kind of attack it is, how heavy, what bosses can be weak to. */
interface Kind {
  atk: Attack;
  el?: Element;
  mat?: Material;
  size: number;
  wt: number;
  n?: number;
  tags: Tag[];
  lines: [string, string];
}

const KINDS: Record<Move, Kind> = {
  punch: { atk: "swing", mat: "flesh", size: 3, wt: 2, tags: ["blunt"], lines: ["Right on the button!", "That one had a return address."] },
  uppercut: { atk: "swing", mat: "flesh", size: 3, wt: 3, tags: ["blunt"], lines: ["Say hello to the clouds!", "Going up!"] },
  kick: { atk: "swing", mat: "flesh", size: 3, wt: 2, tags: ["blunt"], lines: ["Shoe size: ouch.", "Foot, meet face."] },
  flurry: { atk: "swing", mat: "flesh", size: 3, wt: 3, tags: ["blunt"], lines: ["Too many to count!", "Hands like hail!"] },
  slam: { atk: "swing", mat: "stone", size: 4, wt: 4, tags: ["blunt", "heavy"], lines: ["The floor felt that!", "Straight into the ground!"] },
  spin: { atk: "swing", el: "wind", mat: "flesh", size: 3, wt: 2, tags: ["blunt", "wind"], lines: ["Round and round and OUCH!", "Do not try this at home."] },
  tackle: { atk: "swing", mat: "flesh", size: 3, wt: 3, tags: ["blunt", "heavy"], lines: ["Full body contact!", "No brakes!"] },
  cut: { atk: "swing", mat: "metal", size: 3, wt: 2, tags: ["blade", "metal"], lines: ["Clean cut!", "Sliced, not stirred."] },
  claw: { atk: "swing", mat: "flesh", size: 3, wt: 2, tags: ["blade", "animal"], lines: ["Three lines, one signature.", "Somebody needs a manicure."] },
  bite: { atk: "trap", mat: "flesh", size: 4, wt: 3, tags: ["pierce", "animal"], lines: ["Chomp!", "It has not eaten all day."] },
  airslash: { atk: "throw", el: "wind", mat: "ice", size: 3, wt: 2, tags: ["blade", "wind"], lines: ["The air itself cuts!", "Never saw it coming."] },
  knives: { atk: "shoot", mat: "metal", size: 2, wt: 1, n: 6, tags: ["blade", "pierce", "metal"], lines: ["Six gifts, all pointy.", "Silent and rude."] },
  arrow: { atk: "throw", mat: "wood", size: 2, wt: 2, tags: ["pierce", "wooden"], lines: ["Bullseye!", "Straight from the forest."] },
  spear: { atk: "throw", mat: "metal", size: 4, wt: 3, tags: ["pierce", "metal"], lines: ["To the point!", "An olympic throw!"] },
  bullets: { atk: "shoot", mat: "metal", size: 3, wt: 2, n: 9, tags: ["bullet", "metal"], lines: ["Lead delivery!", "Loud and rude!"] },
  snipe: { atk: "throw", mat: "metal", size: 3, wt: 4, tags: ["bullet", "pierce"], lines: ["One shot. One regret.", "Hold your breath..."] },
  rocket: { atk: "bomb", el: "fire", mat: "metal", size: 4, wt: 3, tags: ["explosive", "metal"], lines: ["Houston, YOU have a problem!", "Return to sender: impossible."] },
  missiles: { atk: "swarm", el: "fire", mat: "metal", size: 3, wt: 3, n: 7, tags: ["explosive", "metal"], lines: ["They know where you live!", "Seven little rockets..."] },
  grenade: { atk: "bomb", el: "fire", mat: "metal", size: 3, wt: 3, tags: ["explosive", "metal"], lines: ["Catch!", "Three, two, never mind."] },
  airstrike: { atk: "drop", el: "fire", mat: "metal", size: 5, wt: 4, tags: ["explosive", "heavy"], lines: ["Danger close!", "Permission to flatten: granted."] },
  blast: { atk: "bomb", el: "fire", mat: "stone", size: 4, wt: 3, tags: ["explosive", "fire"], lines: ["BOOM means BOOM!", "Wear a helmet."] },
  laser: { atk: "beam", el: "light", mat: "glass", size: 3, wt: 2, tags: ["light", "tech"], lines: ["Do not look into the beam!", "Perfectly straight. Perfectly rude."] },
  ball: { atk: "throw", el: "fire", mat: "glass", size: 3, wt: 2, tags: [], lines: ["Special delivery!", "Fresh from both hands!"] },
  breath: { atk: "beam", el: "fire", mat: "glass", size: 3, wt: 2, tags: [], lines: ["Full pressure!", "Open wide and stand back!"] },
  bolt: { atk: "drop", el: "electric", mat: "glass", size: 3, wt: 3, tags: ["electric"], lines: ["The sky takes sides!", "Shocking behavior!"] },
  ice: { atk: "trap", el: "ice", mat: "ice", size: 3, wt: 3, tags: ["cold"], lines: ["Chill out!", "Winter came early."] },
  quake: { atk: "trap", mat: "stone", size: 4, wt: 4, tags: ["stone", "heavy"], lines: ["The ground has an opinion!", "Mind the gap!"] },
  boulder: { atk: "drop", mat: "stone", size: 4, wt: 5, tags: ["stone", "heavy", "blunt"], lines: ["Rock beats face!", "Heads up. Too late."] },
  tornado: { atk: "charge", el: "wind", mat: "cloth", size: 4, wt: 3, tags: ["wind"], lines: ["Hold on to your hat!", "Partly cloudy, mostly painful."] },
  gas: { atk: "swarm", el: "poison", mat: "slime", size: 3, wt: 2, n: 6, tags: ["poison", "gross"], lines: ["Do NOT breathe in!", "It smells like losing."] },
  sonic: { atk: "beam", el: "sound", mat: "glass", size: 3, wt: 2, tags: ["sound"], lines: ["Too loud for the neighbors!", "Turn it DOWN!"] },
  shield: { atk: "guard", el: "light", mat: "glass", size: 3, wt: 2, tags: ["light"], lines: ["Nothing gets through!", "Try that again. Please."] },
  dragon: { atk: "charge", el: "fire", mat: "flesh", size: 4, wt: 3, tags: ["animal"], lines: ["It answers to nobody!", "Longer than the queue for the toilets!"] },
  phoenix: { atk: "drop", el: "fire", mat: "flesh", size: 4, wt: 2, tags: ["animal"], lines: ["Out of the ashes, into your face!", "That bird is well done!"] },
  tentacles: { atk: "trap", mat: "flesh", size: 4, wt: 3, tags: ["animal", "gross"], lines: ["Something lives down there!", "Eight arms, no manners."] },
  vines: { atk: "trap", mat: "plant", size: 3, wt: 2, tags: ["plant"], lines: ["The garden fights back!", "Somebody forgot to mow."] },
  geyser: { atk: "trap", el: "water", mat: "glass", size: 4, wt: 3, tags: [], lines: ["Going up, no stairs!", "Straight from the pipes!"] },
  swarm: { atk: "swarm", mat: "flesh", size: 2, wt: 2, n: 12, tags: ["insect", "animal"], lines: ["They brought the family!", "Do not wave your arms!"] },
  stampede: { atk: "charge", mat: "flesh", size: 4, wt: 3, n: 5, tags: ["animal", "heavy"], lines: ["Out of the way!", "Hooves first, questions later!"] },
  roller: { atk: "charge", el: "ice", mat: "ice", size: 4, wt: 3, tags: ["heavy"], lines: ["It only gets bigger!", "Strike!"] },
  whip: { atk: "swing", mat: "cloth", size: 3, wt: 2, tags: [], lines: ["Get over here!", "Come closer. Closer."] },
  boomerang: { atk: "throw", mat: "wood", size: 2, wt: 2, n: 2, tags: ["wooden", "blunt"], lines: ["It always comes back!", "Two for one!"] },
  drill: { atk: "swing", mat: "metal", size: 3, wt: 3, tags: ["pierce", "metal"], lines: ["Open wide!", "Right through the wall!"] },
  train: { atk: "charge", mat: "metal", size: 4, wt: 3, tags: ["vehicle", "metal", "heavy"], lines: ["Mind the gap!", "Right on time!"] },
  ufo: { atk: "drop", mat: "metal", size: 4, wt: 3, tags: ["tech"], lines: ["They come in peace. Mostly.", "One passenger to go!"] },
  swordrain: { atk: "drop", mat: "metal", size: 4, wt: 2, n: 9, tags: ["blade", "metal"], lines: ["Cloudy, with a chance of swords!", "Look up. Too late."] },
  gravity: { atk: "trap", el: "magic", mat: "glass", size: 3, wt: 3, tags: ["heavy"], lines: ["What goes up...", "You look heavy today!"] },
  web: { atk: "throw", el: "sticky", mat: "cloth", size: 3, wt: 2, tags: [], lines: ["Stuck on you!", "Caught one!"] },
  snake: { atk: "trap", el: "poison", mat: "flesh", size: 4, wt: 3, tags: ["animal", "poison"], lines: ["Somebody needs a hug!", "Hisss-tory!"] },
  golem: { atk: "swing", mat: "stone", size: 4, wt: 4, tags: ["stone", "heavy", "blunt"], lines: ["The floor hits back!", "Rock solid advice!"] },
  shards: { atk: "swarm", el: "magic", mat: "glass", size: 3, wt: 2, n: 8, tags: ["blade"], lines: ["Seven years of bad luck!", "Sharp idea!"] },
  feathers: { atk: "swarm", el: "wind", mat: "cloth", size: 3, wt: 1, n: 10, tags: ["blade", "wind"], lines: ["Light as a feather. Not really.", "Ruffled!"] },
  reaper: { atk: "swing", el: "dark", mat: "metal", size: 4, wt: 3, tags: ["blade", "dark"], lines: ["Your name was on the list!", "He works weekends!"] },
  haunt: { atk: "swarm", el: "magic", mat: "cloth", size: 3, wt: 1, n: 5, tags: ["dark"], lines: ["Boo!", "This place has a past!"] },
  starfall: { atk: "drop", el: "light", mat: "glass", size: 3, wt: 2, n: 7, tags: ["light"], lines: ["Make a wish!", "Five stars!"] },
  quicksand: { atk: "trap", mat: "stone", size: 3, wt: 2, tags: ["stone"], lines: ["Going down!", "Do not struggle. Or do."] },
  piano: { atk: "drop", mat: "wood", size: 4, wt: 5, tags: ["heavy", "blunt"], lines: ["That was in B flat!", "Special delivery from upstairs!"] },
  tank: { atk: "bomb", mat: "metal", size: 4, wt: 5, tags: ["vehicle", "metal", "explosive"], lines: ["Tanks for coming!", "Parked. Loaded. Rude."] },
  mech: { atk: "swing", mat: "metal", size: 4, wt: 4, tags: ["metal", "tech", "blunt"], lines: ["Batteries included!", "Beep. Boop. Boom."] },
  chopper: { atk: "shoot", mat: "metal", size: 3, wt: 3, n: 14, tags: ["vehicle", "bullet", "metal"], lines: ["Get to it!", "Air support is here!"] },
  wrecker: { atk: "charge", mat: "metal", size: 4, wt: 5, tags: ["metal", "heavy", "blunt"], lines: ["Came in hard!", "Under demolition!"] },
  cage: { atk: "trap", mat: "metal", size: 4, wt: 3, tags: ["metal"], lines: ["No visitors!", "Straight to jail!"] },
  lasergrid: { atk: "beam", mat: "glass", size: 3, wt: 1, n: 3, tags: ["tech", "light"], lines: ["Limbo or jump!", "Mind the red lines!"] },
  skybeam: { atk: "beam", el: "light", mat: "glass", size: 4, wt: 2, tags: ["tech", "light"], lines: ["Smile for the satellite!", "Bright idea, straight down!"] },
  turret: { atk: "shoot", mat: "metal", size: 3, wt: 3, n: 12, tags: ["bullet", "tech", "metal"], lines: ["It never blinks!", "Somebody left the gun running."] },
  minefield: { atk: "trap", mat: "metal", size: 3, wt: 3, n: 5, tags: ["explosive", "metal"], lines: ["Watch your step!", "Do not step on anything. Anything."] },
  catapult: { atk: "drop", mat: "stone", size: 4, wt: 3, tags: ["stone", "wooden", "blunt"], lines: ["Medieval mail!", "Lever, meet face."] },
  guillotine: { atk: "drop", mat: "metal", size: 4, wt: 3, tags: ["blade", "metal"], lines: ["Just a little off the top!", "Heads will roll!"] },
  sawblade: { atk: "charge", mat: "metal", size: 3, wt: 3, tags: ["blade", "metal"], lines: ["It cuts corners!", "Going round in circles, toward you!"] },
  firewall: { atk: "trap", el: "fire", mat: "glass", size: 4, wt: 2, tags: ["fire"], lines: ["You shall not pass!", "No entry. Very hot."] },
  broadside: { atk: "bomb", mat: "wood", size: 4, wt: 3, n: 5, tags: ["explosive", "wooden", "vehicle"], lines: ["Fire at will! Sorry, Will.", "Shiver your timbers!"] },
  biker: { atk: "charge", mat: "metal", size: 3, wt: 3, tags: ["vehicle", "metal"], lines: ["No brakes!", "Move or be parked on!"] },
  nunchucks: { atk: "swing", mat: "wood", size: 2, wt: 2, tags: ["wooden", "blunt"], lines: ["Two sticks, one chain, no mercy!", "Be like water. With sticks."] },
  ballgame: { atk: "throw", mat: "cloth", size: 2, wt: 2, tags: ["blunt"], lines: ["Goal!", "Heads up!"] },
  zombies: { atk: "swarm", mat: "flesh", size: 3, wt: 2, n: 5, tags: ["dark", "gross"], lines: ["They only want your brain!", "Dead tired. Still walking."] },
  sandworm: { atk: "trap", mat: "flesh", size: 4, wt: 3, tags: ["animal", "heavy"], lines: ["The ground is hungry!", "Do not walk in rhythm!"] },
  trex: { atk: "drop", mat: "flesh", size: 4, wt: 3, tags: ["animal", "heavy"], lines: ["Tiny arms, huge opinion!", "Extinct? Tell him that."] },
  whale: { atk: "drop", el: "water", mat: "flesh", size: 5, wt: 5, tags: ["animal", "heavy", "water"], lines: ["Whale, hello there!", "Thar she falls!"] },
  wolves: { atk: "swarm", mat: "flesh", size: 3, wt: 2, n: 3, tags: ["animal"], lines: ["The whole pack is hungry!", "Who let them out?"] },
  gorilla: { atk: "swing", mat: "flesh", size: 4, wt: 4, tags: ["animal", "heavy", "blunt"], lines: ["No banana, no mercy!", "He skipped no arm day!"] },
  scorpion: { atk: "trap", el: "poison", mat: "flesh", size: 4, wt: 3, tags: ["animal", "poison", "pierce"], lines: ["Mind the tail!", "Two claws and a point!"] },
  portal: { atk: "swing", el: "magic", mat: "flesh", size: 3, wt: 3, tags: ["blunt"], lines: ["Knock knock. From behind.", "Long arm, short cut!"] },
  ninja: { atk: "swarm", mat: "metal", size: 3, wt: 2, n: 3, tags: ["blade"], lines: ["You saw nothing!", "They were here the whole time."] },
  grapple: { atk: "swing", mat: "flesh", size: 3, wt: 3, tags: ["blunt"], lines: ["Down you go!", "The floor says hello!"] },
};

/** Phrases, singular, longest wins. A colon adds an element, a number changes how many there are, @ sets the weight. */
const SAID: Record<Move, string> = {
  punch: "punch, jab, hook, left hook, right hook, haymaker, knuckle sandwich, fist, elbow, elbow strike, slap, backhand, karate chop, chop, straight right, one inch punch, superman punch, brass knuckle, falcon punch:fire, knockout punch, sucker punch, boxing glove",
  uppercut: "uppercut, shoryuken:fire, rising punch, chin punch, dragon punch:fire, rising uppercut",
  kick: "kick, roundhouse, roundhouse kick, drop kick, dropkick, flying kick, side kick, axe kick, knee, knee strike, flying knee, high kick, low kick, front kick, back kick, karate kick, bicycle kick, heel kick, kung fu kick, spartan kick, leg sweep",
  flurry: "flurry, combo, punch combo, punch barrage, hundred fist, rapid punch, rapid fire punch, machine gun punch, ora ora, ora ora ora, muda muda, muda muda muda, beat down, beatdown, pummel, gatling punch, fist of fury, kick barrage, kung fu, karate, martial art, boxing",
  slam: "slam, body slam, ground slam, ground pound, stomp, suplex, elbow drop, pile driver, piledriver, power bomb, powerbomb, hammer fist, smash, crush, belly flop, hammer, war hammer, sledgehammer, chokeslam, choke slam, overhead smash",
  spin: "spin attack, spinning kick, tornado kick, hurricane kick, whirlwind attack, spin kick, spinning attack, windmill, blade storm, bladestorm, cyclone kick, breakdance",
  tackle: "tackle, headbutt, head butt, shoulder bash, body check, bull rush, shoulder charge, ram, body slam charge, spear tackle, charge, bash, shove, push, rugby tackle, clothesline, lariat",
  cut: "sword, slash, sword slash, sword strike, katana, katana slash, cut, slice, blade, stab, knife, dagger, machete, scythe, sabre, saber, battle axe, axe, great sword, greatsword, excalibur:light, lightsaber:light, light saber:light, samurai sword, samurai slash, iaido, quick draw, backstab, rapier, cleave, bayonet, sword combo, broadsword, cutlass, longsword",
  claw: "claw, claw slash, scratch, claw swipe, wolverine claw, slash claw, tiger claw, bear claw, dragon claw:fire, claw attack, fury swipe",
  bite: "bite, shark bite, shark attack, shark, dragon bite:fire, wolf bite, vampire bite:dark, crocodile bite, snake bite:poison, chomp, crunch, bear trap, jaw, t rex bite, venom bite:poison, crocodile",
  airslash: "air slash, wind blade, wind slash, air cutter, wind cutter, crescent slash, flying slash, sword beam:light, sword wave, energy slash:magic, getsuga tensho:dark, moon slash:light, vacuum blade, shadow slash:dark, blade beam:light, ranged slash, wave slash",
  knives: "shuriken, ninja star, throwing star, throwing knife, knife throw, kunai, throwing axe, blade barrage, dart, throwing dagger, needle, senbon, knife barrage, chakram, saw blade, sawblade, buzz saw",
  arrow: "arrow, bow, bow and arrow, bow arrow, crossbow, arrow shot, long bow, longbow, fire arrow:fire, explosive arrow:fire, archery, bolt arrow, triple shot",
  spear: "spear, javelin, trident:water, harpoon, lance, spear throw, halberd, pike, gungnir:light, holy lance:light, lightning spear:electric, spear of light:light",
  bullets: "gun 5, machine gun 12, pistol 4, rifle 7, assault rifle 10, shotgun 8, minigun 14, mini gun 14, gatling gun 14, revolver 5, bullet 7, bullet storm 14, uzi 12, ak47 10, ak 47 10, handgun 4, gunshot 4, gun shot 4, shoot 5, headshot 3, head shot 3, turret 12, glock 5, desert eagle 3, submachine gun 12, gunfire 10, open fire 10, dual pistol 8, rapid fire 12, tommy gun 12, blaster 7:magic, paintball gun 9:magic",
  snipe: "sniper, sniper rifle, snipe, sniper shot, railgun:electric, rail gun:electric, long shot, awp, cannon, tank shell, cannonball, cannon ball, artillery, tank cannon",
  rocket: "rocket, rocket launcher, missile, rpg, bazooka, homing missile, torpedo:water, guided missile, cruise missile, rocket fist",
  missiles: "missile barrage, missile swarm, rocket barrage, missile storm, cluster missile, micro missile, missile rain, firework:magic, rocket storm, homing missile barrage, multi missile",
  grenade: "grenade, hand grenade, bomb, dynamite, tnt, c4, frag grenade, molotov, molotov cocktail, sticky bomb:sticky, time bomb, pipe bomb, flash bang:light, flashbang:light, stun grenade:electric, ice bomb:ice, landmine, land mine, mine, explosive, water balloon:water",
  airstrike: "airstrike, air strike, orbital strike, bombing run, carpet bombing, carpet bomb, napalm, bombardment, artillery strike, drone strike, air raid, ion cannon:light, mortar, cluster bomb",
  blast: "explosion, explode, blast, boom, kaboom, detonate, detonation, self destruct, fire blast, energy explosion:magic, plasma explosion:magic, combust, combustion, lava, lava burst, magma",
  laser: "laser, laser beam, laser eye, laser gun, eye laser, heat vision:fire, laser vision, ray gun, plasma beam:magic, plasma gun:magic, plasma rifle:magic, plasma cannon:magic, energy beam:magic, ray, death ray:dark, ice beam:ice, freeze ray:ice, laser cannon, photon beam, photon cannon, solar beam, light beam, proton beam",
  ball: "fireball, fire ball, energy ball:magic, ki blast:magic, energy blast:magic, magic missile:magic, plasma ball:magic, plasma blast:magic, shadow ball:dark, hadouken:water, hadoken:water, snowball:ice, ice ball:ice, water ball:water, dark orb:dark, lightning ball:electric, ball lightning:electric, fire blast ball, magic ball:magic, magic bolt:magic, arcane blast:magic, chaos orb:dark, sun ball:light, aura sphere:magic, energy orb:magic, fire spell, eldritch blast:dark, water bullet:water, acid ball:poison, sludge bomb:poison",
  breath: "flamethrower, flame thrower, fire breath, dragon breath, breathe fire, fire, flame, burn, inferno, dragon fire, dragon, ice breath:ice, frost breath:ice, blizzard:ice, water jet:water, water gun:water, water blast:water, hydro pump:water, water cannon:water, pressure washer:water, fire hose:water, fire hydrant:water, acid spray:poison, pepper spray:poison, acid:poison, poison breath:poison, venom spit:poison, steam:wind, wind blast:wind, air blast:wind, gust:wind, heat wave, wildfire, hell fire, ignite, incinerate",
  bolt: "lightning, lightning bolt, lightning strike, thunder, thunderbolt, thunder strike, thunder bolt, thundershock, thunder shock, zap, shock, electric shock, electrocute, electricity, taser, tesla coil, zeus, zeus bolt, thor, thunder clap, thunderclap, thunder storm, thunderstorm, lightning storm, holy smite:light, smite:light, static shock, high voltage, mjolnir, thor hammer, tase, emp",
  ice: "ice, ice spike, ice spear, icicle, freeze, ice blast, ice attack, frostbite, frost, ice shard, ice wall spike, ice storm, frozen ground, ice crystal, hail, hailstorm, hail storm, deep freeze, freeze blast, frost nova, cryo",
  quake: "earthquake, quake, earth spike, rock spike, stone spike, ground spike, tremor, seismic slam, seismic toss, earth shatter, earth bending, earthbending, fissure, rock wall, spike, spike trap, stalagmite, landslide, rock slide, rockslide",
  boulder: "boulder, rock, rock throw, throw rock, stone, falling rock, meteor:fire, meteor strike:fire, asteroid:fire, comet:ice, meteorite:fire, giant rock, brick, rock smash",
  tornado: "tornado, twister, cyclone, hurricane, whirlwind, wind storm, windstorm, fire tornado:fire, dust devil, sandstorm, sand storm, typhoon, whirlpool:water, water tornado:water, sharknado:water",
  gas: "poison gas, gas, toxic gas, toxic cloud, poison cloud, tear gas, poison, venom, toxin, acid rain, smoke bomb:dark, stink bomb, toxic waste, mustard gas, smog, plague, virus, radiation, nerve gas, fart, poison bomb, toxic spill",
  sonic: "scream, sonic boom, sonic scream, roar, dragon roar, lion roar, shockwave, shock wave, sound wave, yell, screech, battle cry, war cry, howl, sonic blast, sonic wave, force push:magic, repulsor:magic, telekinesis:magic, mind blast:magic, psychic blast:magic, psychic:magic, bass drop, air cannon:wind, pulse:magic, shout",
  shield: "shield, force field, forcefield, block, barrier, energy shield, magic barrier, protect, defend, defense, parry, guard, bubble shield, wall, iron wall, dodge",
  dragon: "dragon strike, dragon dance, dragon rush, dragon spirit, fire dragon, fire dragon jutsu, water dragon:water, water dragon jutsu:water, ice dragon:ice, thunder dragon:electric, lightning dragon:electric, shadow dragon:dark, light dragon:light, wind dragon:wind, storm dragon:electric, poison dragon:poison, sea serpent:water, wyvern, hydra, dragon attack, release the dragon",
  phoenix: "phoenix, fire bird, firebird, phoenix strike, phoenix dive, eagle strike:wind, eagle attack:wind, hawk strike:wind, falcon strike:wind, thunder bird:electric, thunderbird:electric, ice bird:ice, raven strike:dark, phoenix flame, phoenix rise, dive bomb bird",
  tentacles: "tentacle, tentacle slam, tentacle attack, kraken, kraken attack, octopus attack, squid attack, tentacle whip, release the kraken, cthulhu:dark, shadow tentacle:dark, shadow hand:dark",
  vines: "vine, vine whip, vine trap, thorn vine, thorn whip, root trap, entangle, bramble, wood style, wood jutsu, plant attack, poison ivy:poison, venus flytrap, venus fly trap, grass knot, leech seed:poison, overgrowth, nature wrath, wrath of nature, thorn trap",
  geyser: "geyser, water geyser, water pillar, water spout, waterspout, steam vent:wind, lava geyser:fire, lava pillar:fire, volcano:fire, eruption:fire, volcanic eruption:fire, volcano eruption:fire, fire pillar:fire, pillar of fire:fire, flame pillar:fire, magma pillar:fire, fire geyser:fire, acid geyser:poison, oil geyser:sticky",
  swarm: "swarm, bee swarm, swarm of bee, killer bee, angry bee, bee attack, wasp swarm, wasp attack, hornet swarm, hornet nest, locust swarm, locust plague, swarm of locust, bat swarm:dark, swarm of bat:dark, bat attack:dark, crow swarm:dark, murder of crow:dark, crow attack:dark, insect swarm, bug swarm, spider swarm, swarm of spider, rat swarm, swarm of rat, piranha attack:water, piranha swarm:water, firefly swarm:fire, nanobot, nanobot swarm:electric, angry wasp",
  stampede: "stampede, bull stampede, bull charge, charging bull, angry bull, raging bull, rhino charge, charging rhino, rhino attack, elephant stampede, elephant charge, buffalo stampede, horse stampede, cavalry, cavalry charge, wild horse, goat attack, bull attack, boar charge, animal stampede",
  roller: "avalanche, rolling snowball, snow boulder, rolling boulder:none, rolling rock:none, bowling ball:none, bowling:none, rolling thunder:electric, rolling stone:none, fire wheel:fire, wheel of fire:fire, flame wheel:fire, rolling fireball:fire, road roller:none, steamroller:none, steam roller:none, rollout:none, wrecking wheel:none",
  whip: "whip, whip crack, whiplash, chain whip, chain, chain pull, fire whip, flame whip, lasso, grappling hook, grapple hook, grapple, scorpion spear, get over here, meat hook, hook shot, hookshot, hook and chain, bullwhip, chain hook, kusarigama, rope dart, chain of blade",
  boomerang: "boomerang, razor boomerang, boomerang throw, shield throw, captain america shield, frisbee, disc throw, throwing disc, hammer throw, returning axe, batarang, glaive throw, flying guillotine, tron disc:light, discus, discus throw",
  drill: "drill, drill attack, drill punch, giga drill, power drill, drill arm, drill rush, drill strike, spiral drill, chainsaw attack, chainsaw slash, jackhammer, jack hammer, drill breaker, giga drill breaker",
  train: "train attack, train crash, bullet train, freight train, runaway train, steam train, train wreck, locomotive, subway train, train smash, ghost train:dark, express train, truck attack, truck crash, bus crash, car crash",
  ufo: "ufo, ufo attack, alien abduction, alien attack, abduct, abduction, tractor beam, flying saucer, alien invasion, mothership, alien ship, alien laser",
  swordrain: "sword rain, rain of sword, raining sword, blade rain, rain of blade, sword storm, storm of sword, sword barrage, falling sword, sword shower, dagger rain, rain of dagger, knife rain, rain of knife, spear rain, rain of spear, arrow rain, rain of arrow, arrow storm, arrow barrage, arrow volley",
  gravity: "gravity, gravity crush, gravity press, gravity slam, gravity field, gravity well, gravity push, gravity pull, gravity bomb, gravity attack, gravity manipulation, increase gravity, heavy gravity, crushing gravity, planet weight",
  web: "web, spider web, web shot, web shooter, web attack, web trap, web sling, cobweb, net, net trap, net throw, throw net, net gun, fishing net, spider attack, spiderman, spider man, glue bomb, glue gun, glue trap, slime, slime ball, slime attack, slime bomb, goo, goo bomb, tar, tar pit, sticky trap, honey trap, bubble gum bomb, gum trap",
  snake: "snake, snake attack, cobra, cobra strike, viper, viper strike, python, python squeeze, anaconda, constrict, constrictor, serpent, serpent strike, snake wrap, king cobra, fire snake:fire, shadow snake:dark, basilisk:dark",
  golem: "golem, golem punch, stone golem, rock golem, earth golem, golem fist, rock fist, stone fist, earth fist, stone hand, rock hand, sand hand, earth hand, ice golem:ice, lava golem:fire, magma golem:fire, mountain fist, earth uppercut",
  shards: "crystal storm, crystal shard, crystal spike, crystal barrage, glass shard, broken glass, shard storm, glass storm, diamond shard, diamond dust:ice, crystal attack, mirror shard, shattered glass, gem storm, crystal rain",
  feathers: "feather, feather storm, feather barrage, feather blade, feather dart, razor feather, wing attack, wing blade, steel wing, angel feather:light, raven feather:dark, fire feather:fire, feather dance",
  reaper: "reaper, grim reaper, death reaper, soul reaper, death scythe, soul scythe, reaper slash, soul steal, soul drain, soul slash, harvest soul, grim scythe, angel of death, summon death",
  haunt: "haunt, haunting, poltergeist, banshee, banshee wail, phantom, phantom strike, phantom rush, spirit swarm, spirit rush, ghost swarm, ghost army, ghost attack, angry ghost, wraith, specter, ghost rush",
  starfall: "starfall, star fall, falling star, shooting star, star barrage, star storm, star rain, rain of star, star shower, star strike, stardust, star burst, starburst, wish upon star",
  quicksand: "quicksand, quick sand, sinkhole, sink hole, pitfall, trap door, trapdoor, bottomless pit, mud pit, sand trap, sand pit, swallow ground, ground swallow, sand coffin, sand burial, swamp:poison, lava pit:fire",
  piano: "piano drop, falling piano, drop piano, grand piano drop, anvil, anvil drop, falling anvil, safe drop, falling safe, chandelier drop, chandelier, falling chandelier, fridge drop, falling fridge, ton of brick, cartoon anvil",
  tank: "tank, tank attack, battle tank, war tank, tank blast, tank fire, armored tank, tank strike, panzer, howitzer, tank assault, siege tank",
  mech: "mech, mecha, mech punch, mecha punch, robot punch, robot fist, robot attack, robot arm, mech suit punch, mech attack, mecha attack, mech stomp, transformer, robot smash, titanfall, iron robot",
  chopper: "helicopter, helicopter attack, attack helicopter, chopper, chopper attack, apache, gunship, apache helicopter, helicopter strike, drone attack, drone swarm, attack drone, air support, strafing run, strafe run, fighter jet, jet strike",
  wrecker: "wrecking ball, wrecker, demolition ball, demolition, demolish, pendulum, battering ram, swinging log, log trap, swinging axe, crane attack, swinging ball, ball and chain, flail, morning star, mace swing",
  cage: "cage, steel cage, iron cage, jail, prison, jail cell, prison cell, lock up, cage trap, cage drop, iron maiden, behind bar, arrest, imprison, cage match, spike cage, ice cage:ice, ice prison:ice, lightning cage:electric",
  lasergrid: "laser grid, laser net, laser cage, laser wall, laser trap, laser fence, laser tripwire, laser web, laser maze, laser sweep, laser line, light grid",
  skybeam: "satellite laser, satellite beam, satellite strike, space laser, orbital laser, orbital beam, laser from space, sky beam, sky laser, beam from sky, light pillar, pillar of light, heaven beam, judgement beam, sun strike, sunstrike, sun beam",
  turret: "turret, sentry gun, auto turret, gun turret, sentry turret, machine gun turret, laser turret:light, flame turret:fire, ice turret:ice, sentry, defense turret",
  minefield: "minefield, mine field, naval mine, sea mine, proximity mine, field of mine, land mine field, mine trap, bear mine",
  catapult: "catapult, trebuchet, siege weapon, ballista, catapult shot, slingshot, sling shot, mangonel, flaming catapult:fire",
  guillotine: "guillotine, guillotine drop, execution, falling axe, falling blade, executioner, executioner axe, beheading, behead",
  sawblade: "rolling saw, rolling blade, circular saw, spinning saw, rolling saw blade, saw, ripsaw, spinning blade, rolling sawblade, blade wheel",
  firewall: "fire wall, wall of fire, firewall, wall of flame, flame wall, ring of fire, circle of fire, fire ring, fire circle, fire barrier, ice wall:ice, wall of ice:ice, wall of lightning:electric, lightning wall:electric, electric wall:electric",
  broadside: "pirate ship, broadside, cannon broadside, pirate attack, battleship, warship, war ship, pirate, ghost ship:dark, viking ship, cannon barrage, cannon volley, ship cannon, destroyer ship, navy strike, naval strike",
  biker: "motorcycle, motorbike, motor bike, dirt bike, biker, biker gang, motorcycle crash, race car, racing car, monster truck, monster truck attack, sports car, ghost rider:fire, hit and run, run over, car, drift, tractor, steamroller, steam roller, bulldozer",
  nunchucks: "nunchuck, nunchaku, nun chuck, bo staff, staff, quarterstaff, quarter staff, staff spin, three section staff, tonfa, escrima, stick fighting, baton",
  ballgame: "football, soccer ball, soccer kick, basketball, slam dunk, dodgeball, dodge ball, volleyball, volleyball spike, baseball, home run, penalty kick, free kick, cannon shot kick, tennis ball, tennis serve, rugby ball, golf ball, cricket ball, hockey puck, fastball, fast ball, curveball, curve ball",
  zombies: "zombie, zombie horde, zombie army, horde of zombie, zombie apocalypse, undead army, undead, army of dead, army of the dead, skeleton army, skeleton, skeleton warrior, walking dead, mummy, mummy attack, raise dead, raise the dead, necromancy",
  sandworm: "sandworm, sand worm, worm, death worm, earth worm, earthworm, burrow, underground attack, dune worm, tremor worm",
  trex: "t rex, trex, tyrannosaurus, tyrannosaurus rex, dinosaur, dinosaur attack, dino, dino attack, raptor, raptor attack, velociraptor, triceratop, godzilla, jurassic",
  whale: "whale, whale drop, falling whale, blue whale, whale splash, orca, orca attack, killer whale, whale slam, moby dick, flying whale",
  wolves: "wolf, wolf pack, wolve, pack of wolf, pack of wolve, werewolf, werewolf attack, hell hound:fire, hellhound:fire, ice wolf:ice, shadow wolf:dark, spirit wolf:magic, dire wolf, attack dog, guard dog, dog attack, angry dog, pack of dog, hyena, tiger, tiger attack, lion, lion attack, panther, leopard, jaguar, cheetah",
  gorilla: "gorilla, gorilla smash, gorilla punch, king kong, kong, ape, angry gorilla, monkey, monkey attack, monkey king, yeti:ice, yeti attack:ice, bigfoot, bear, bear attack, bear hug, polar bear:ice, grizzly, grizzly bear, angry bear",
  scorpion: "scorpion, scorpion sting, scorpion attack, scorpion tail, crab:none, crab attack:none, crab claw:none, lobster:none, lobster claw:none",
  portal: "portal, portal punch, portal attack, portal kick, portal gun, portal strike, wormhole, wormhole punch, dimension door, magic portal, dark portal:dark, fire portal:fire, sneak portal, trans dimensional punch",
  ninja: "ninja, ninja attack, ninja ambush, ninja strike, ninja army, ninja assassin, ambush, assassin, assassinate, assassination, backstab, back stab, sneak attack, surprise attack, stealth attack, shinobi, stealth kill, samurai, samurai strike, samurai slash",
  grapple: "judo, judo throw, hip throw, wrestling, wrestle, wrestling move, grapple throw, grab, grab and throw, headlock, head lock, choke, choke hold, chokehold, sleeper hold, arm bar, armbar, body throw, shoulder throw, back throw, tombstone, rko, stone cold stunner, f5, toss, bear throw, neck break, neck breaker, backbreaker, back breaker",
};

/** Words in front of a move that change its element. "Ice punch", "poison arrow", "holy sword". */
const TWIST: Record<string, Element> = {};
for (const [el, words] of [
  ["fire", "fire flaming flame burning blazing inferno hell hot lava magma phoenix explosive solar sun atomic"], ["ice", "ice icy frozen freezing frost frosty cold arctic glacier snow"],
  ["water", "water hydro aqua ocean sea wet"], ["electric", "lightning thunder electric electrical shock volt electro static storm"], ["poison", "poison poisoned poisonous toxic venom acid venomou"],
  ["dark", "shadow dark darkness cursed demon demonic void devil death evil ghost night chaos blood vampire"], ["light", "holy light divine angel solar star photon heavenly sacred"],
  ["wind", "wind air hurricane cyclone"], ["magic", "magic magical mystic arcane cosmic energy plasma chi ki psychic spirit chakra laser neon"], ["sound", "sonic sound"],
] as const) for (const w of words.split(" ")) TWIST[w] = el;

/** Words that only add noise. */
const NOISE = new Set(
  ("attack strike hit blast shot move technique jutsu combo final ultimate flying spinning rapid quick fast heavy hard dragon tiger iron steel titanium diamond metal double triple quadruple dual hundred thousand million left right " +
    "to in on at with from for face head chest stomach gut jaw chin doom destruction power full force max maximum rage fury secret special critical brutal violent savage mighty raging furious rising falling jumping running sliding drop throw shoot " +
    "launch fire use do me now him them it you this that boss rival enemy opponent weapon spell burst storm ninja samurai viking spartan warrior knight assassin pro championship sneaky surprise dirty lethal fatal instant kill killer finishing finisher roundhouse").split(" "),
);

interface Phrase {
  words: string[];
  move: Move;
  el?: Element;
  n?: number;
}
/** Every phrase by its last word, because that is what the thing is: a fire PUNCH, a sword SLASH. */
const PHRASES: Phrase[] = MOVES.flatMap((move) =>
  SAID[move].split(", ").map((raw) => {
    const [text, el] = raw.split(":");
    const n = Number(text!.match(/ (\d+)$/)?.[1]);
    const said = Number.isFinite(n) && text !== "ak 47" ? text!.replace(/ \d+$/, "") : text!;
    return { words: ideaKey(said).split(" "), move, ...(el ? { el: el as Element } : {}), ...(Number.isFinite(n) ? { n } : {}) };
  }),
).sort((a, b) => b.words.length - a.words.length);

/** Such a name deserves a whole scene with its own camera. See scene.ts. */
const SCENE = /\b(giant|gigantic|colossal|titan|god|gods|dimension|dimensional|domain|infinite|infinity|meteor (shower|storm|rain)|time|reality|galaxy|universe|world|nuclear|nuke|atomic bomb|thousand cuts|ice age|absolute zero|clone|clones|spirit bomb|genki dama)\b/;

function find(words: readonly string[]): { phrase: Phrase; rest: string[] } | null {
  for (const phrase of PHRASES) {
    const { length } = phrase.words;
    for (let i = 0; i + length <= words.length; i++) {
      if (phrase.words.every((w, k) => w === words[i + k])) return { phrase, rest: [...words.slice(0, i), ...words.slice(i + length)] };
    }
  }
  return null;
}

const MANY = /\b(hundreds?|thousands?|millions?)( of)? (flying )?(swords|blades|daggers|katanas|knives|spears|arrows)\b/;

/** The move somebody shouted, or null when it is something else and the forge should think about it. */
export function moveRecipe(raw: string): Recipe | null {
  const shout = cleanShout(raw);
  if (SCENE.test(shout)) return null;
  const words = ideaKey(shout).split(" ").filter(Boolean);
  // Numbers do not count for an idea, but a thousand swords do not come out of one hand.
  const hit = MANY.test(shout) ? { phrase: { words: ["sword"], move: "swordrain" } as Phrase, rest: [] } : find(words);
  if (!hit || !hit.rest.every((w) => NOISE.has(w) || w in TWIST)) return null;
  const { phrase, rest } = hit, { move } = phrase, kind = KINDS[move];
  const twist = rest.map((w) => TWIST[w]).find((e) => e !== undefined);
  const el = twist ?? phrase.el ?? kind.el ?? "none";
  const recipe: Recipe = {
    name: titleOf(shout), base: phrase.words.at(-1)!, atk: kind.atk, el, mat: kind.mat ?? "metal", size: kind.size, wt: kind.wt,
    n: phrase.n ?? kind.n ?? 1, ammo: "ball", tags: [...new Set([...kind.tags, ...tagsOf(el)])].slice(0, 6),
    line: kind.lines[shout.length % 2]!, parts: [], move,
  };
  // "Kick me" is still a bad idea.
  return sideOf(shout, recipe) === "foe" ? recipe : null;
}

/** Moves that survive a silly word in front: "cheese fireball", "grandma uppercut". Things you hold are better built for real. */
const TWISTABLE = new Set<Move>(["punch", "uppercut", "kick", "flurry", "slam", "tackle", "claw", "bite", "airslash", "rocket", "missiles", "airstrike", "blast", "ball", "breath", "bolt", "tornado", "gas", "sonic", "quake"]);

export function twistOnMove(shout: string): { move: Move; atk: Attack } | null {
  if (SCENE.test(shout.toLowerCase())) return null;
  const words = ideaKey(shout).split(" ");
  const hit = PHRASES.find((p) => p.words.length < words.length && TWISTABLE.has(p.move) && p.words.every((w, i) => w === words[words.length - p.words.length + i]));
  return hit && !["fire", "dragon", "lava", "shark", "crocodile", "ram", "charge", "push", "hammer", "gas", "zeus", "thor", "jaw", "hook", "fist", "mine"].includes(hit.words.join(" ")) ? { move: hit.move, atk: KINDS[hit.move].atk } : null;
}

const tagsOf = (el: Element): Tag[] =>
  (({ fire: ["fire"], ice: ["cold"], water: ["water"], electric: ["electric"], poison: ["poison", "acid"], sticky: ["sticky"], wind: ["wind"], sound: ["sound"], light: ["light", "holy"], dark: ["dark"], magic: ["light"], none: [] }) satisfies Record<Element, Tag[]>)[el];

/** What the crowd yells and the practice bot thinks of: things people really say in a fight. */
export const FIGHT_WORDS = [
  "fireball", "uppercut", "lightning strike", "roundhouse kick", "machine gun", "sword slash", "rocket launcher", "ice spikes", "body slam", "laser beam", "earthquake", "punch combo",
  "tornado", "flamethrower", "shuriken", "meteor strike", "headbutt", "grenade", "shark attack", "poison gas", "sniper shot", "air strike", "shadow slash", "sonic boom",
  "flying kick", "water cannon", "missile barrage", "claw slash", "thunder punch", "boulder", "fire breath", "wind blade", "spear throw", "force field",
  "dragon strike", "phoenix", "kraken", "vine whip", "volcano", "bee swarm", "stampede", "avalanche", "chain whip", "boomerang", "giga drill", "freight train", "alien abduction", "sword rain", "gravity crush", "spider web",
  "cobra strike", "stone golem", "crystal storm", "feather storm", "grim reaper", "poltergeist", "shooting star", "quicksand",
  "falling piano", "battle tank", "mech punch", "attack helicopter", "wrecking ball", "steel cage", "laser grid", "satellite laser",
  "sentry turret", "minefield", "catapult", "guillotine", "rolling saw", "wall of fire", "pirate ship", "monster truck", "nunchucks", "dodgeball",
  "zombie horde", "sandworm", "t rex", "whale drop", "wolf pack", "gorilla smash", "scorpion sting", "portal punch", "ninja ambush", "judo throw",
] as const;
