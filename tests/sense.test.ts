import { describe, expect, it } from "vitest";
import { STARTER } from "../shared/armoryStarter";
import { BOOST_WORDS } from "../shared/boosts";
import { BOSSES } from "../shared/bosses";
import { FIGHT_WORDS, moveRecipe } from "../shared/moves";
import { hinted, senseOf } from "../shared/sense";
import { asAttack, sideOf } from "../shared/temper";
import { wordWeapon } from "../shared/wordWeapon";
import { BOT_WORDS, IDEAS, LISTEN, SLIPS } from "../src/engine/duel/bot";

const list = (text: string) => text.split(",").map((w) => w.trim()).filter(Boolean);

const VALID = list(`
  uppercut, Punch him in the face!, spinning back kick, roundhouse, elbow drop, headbutt, karate chop, suplex, choke him, stabbing, leg sweep,
  katana, baseball bat, bat, brass knuckles, nunchucks, crowbar, chainsaw, frying pan, broken bottle, pitchfork, crossbow, slingshot, catapult, tank, wrecking ball, monster truck, anvil, war hammer, excalibur, mjolnir,
  machine gun, sniper rifle, rocket launcher, nail gun, hand grenade, landmine, nuke, c4,
  fire, fireball, ice spikes, lightning strike, tornado, acid rain, poison gas, water, earthquake, tsunami, meteor shower, black hole, lava, shadow slash, holy light,
  rasengan, kamehameha, getsuga tensho, avada kedavra, hadouken, chidori, bankai, domain expansion, gomu gomu no pistol, za warudo, spirit bomb, thor's hammer, infinite void, hollow purple, water breathing first form, fus ro dah,
  shark attack, release the bees, bee swarm, killer bees, bees, angry goose, rabid squirrel, a pack of wolves, dragon breath, army of rats, unleash the hounds,
  throw a piano, falling piano, piano drop, exploding cake, hit him with a chair, cake bomb, pie in the face, throw a rabbit, burning table, ice cream bomb, exploding fire truck, spring trap, rock throw, rock, attack with a spoon, poisoned apple, drop a fridge on him,
  wings, energy drink, iron armor, health potion, super saiyan, invisibility cloak, teleport, cheetah legs, shield, heal me, clone myself, time stop, frozen trout, bee cannon, fire hose
`);
const NONSENSE = list(`
  rabbit, lock, fridge magnet, table, hello, cake, homework, bunny, a cute rabbit, the lock, big table, chair, piano, grand piano, door, window, sofa, purple sock, wet sock, giant spoon, rubber duck, lunch box, snowman, baguette,
  love letter, birthday cake, hug, thank you, I'm sorry, compliment, nap, I give up, surrender, punch myself, kick me, slap my own face, burn me, good morning, how are you, lets click on it, what time is it, yes, okay, testing testing,
  ice cream, ice cube, iced tea, fire truck, fire station, firefly, fire drill, spring, spring break, bee, butterfly, hedgehog, kangaroo, goose, two dogs, cat food, bow tie, rainbow, hair cut, password, crossword, fruit punch, punch line,
  rock music, rock star, rocket science, hammock, bath bomb, chess club, water bottle, watermelon, light bulb, butter knife, throw a party, throw pillow, coin toss, cough drop, hot dog, teddy bear, jigsaw puzzle, electric guitar, swordfish,
  apple, banana, pizza, school bus, my grandma, laptop, wifi password, shopping bag, blue balloon, monday morning, christmas tree, flower pot, mirror ball, swimsuit
`);

describe("does it make sense as an attack", () => {
  it("has enough examples of both", () => expect(Math.min(new Set(VALID).size, new Set(NONSENSE).size)).toBeGreaterThanOrEqual(60));
  it("lets everything through that hurts, helps or is famous", () => expect(VALID.filter((w) => senseOf(w) !== "valid")).toEqual([]));
  it("turns everything else away, without asking anybody", () => expect(NONSENSE.filter((w) => senseOf(w) !== "nonsense")).toEqual([]));

  it.each([
    ["baseball bat", "fruit bat"], ["rock throw", "rock music"], ["spring trap", "spring"], ["ice spikes", "ice cream"], ["fire", "fire truck"], ["bee swarm", "bee"], ["throw a piano", "piano"], ["exploding cake", "cake"],
    ["throwing knives", "throwing a party"], ["punch", "fruit punch"], ["bomb", "bath bomb"], ["bow and arrow", "bow tie"], ["sword", "swordfish"], ["angry rabbit", "rabbit"], ["clone myself", "punch myself"], ["water cannon", "water bottle"],
  ])("tells %s from %s", (yes, no) => expect([senseOf(yes), senseOf(no)]).toEqual(["valid", "nonsense"]));

  it("asks about the rest, and knows which of those smell of an attack", () => {
    for (const w of ["angry librarian", "haunted lamp", "ice sofa", "sleep spell"]) expect([senseOf(w), hinted(w)], w).toEqual(["unsure", true]);
    for (const w of ["tax audit", "flurgle", "disappointment", "zumba instructor"]) expect([senseOf(w), hinted(w)], w).toEqual(["unsure", false]);
  });

  it("does not care about capitals, dots and fillers", () => {
    expect(senseOf("  Um, THROW... a piano!! ")).toBe("valid");
    expect(senseOf("Um, the RABBIT!")).toBe("nonsense");
    for (const w of ["", " ", "!", "a"]) expect(senseOf(w)).toBe("nonsense");
  });

  it("never suggests a word it would turn away", () => {
    const hints = Object.values(BOSSES).flatMap((b) => b.hints);
    expect([...FIGHT_WORDS, ...BOOST_WORDS, ...hints, ...IDEAS, ...LISTEN, ...BOT_WORDS].filter((w) => senseOf(w) !== "valid")).toEqual([]);
    expect(SLIPS.filter((w) => senseOf(w) !== "nonsense")).toEqual([]);
  });

  it("keeps the fighting starters", () => {
    const left = STARTER.filter((r) => senseOf(r.name) === "valid").map((r) => r.name);
    expect(left).toEqual(["Frozen Trout", "Bee Cannon", "Fire Hose", "Monster Truck"]);
  });
});

describe("a thing that is thrown", () => {
  it("hurts, however sweet it is", () => {
    const cake = wordWeapon("cake");
    expect(sideOf("cake", cake)).toBe("gift");
    expect(asAttack(cake).side).toBe("foe");
    expect(asAttack(moveRecipe("uppercut")!)).toEqual(moveRecipe("uppercut"));
  });
});
