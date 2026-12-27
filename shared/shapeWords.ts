import { singular } from "./idea";
import { SHAPES, type Shape } from "./recipe";

/** The AI often names a part the kit does not have. These are the closest shapes we can build. */
const CLOSEST: Partial<Record<Shape, string>> = {
  ball: "sphere bubble bead orb egg berry blob head body nose tomato apple orange planet moon sun bomb button pea globe dot pepperoni marble meatball onion",
  box: "cube sheet paper page card block brick panel board screen case chest crate drawer toaster fridge oven microwave tv television phone laptop computer plate slab table envelope ticket carton body frame base stamp label letter sign cabinet piano",
  rod: "stick pole handle pipe cylinder leg arm neck stem string rope cable wire cord antenna pencil pen candle straw needle line bar post can button candlestick cigar tail hair bristle log trunk",
  cone: "horn beak nose funnel tornado carrot tip nozzle party-hat tree",
  pyramid: "tent roof house", ring: "donut doughnut hoop bracelet tire loop halo collar band bagel hole vortex portal",
  disc: "coin plate circle dial face clock lid record cd vinyl pizza pancake cookie dish frisbee medal button cymbal wheelbase",
  dome: "bowl helmet shell turtle igloo hill pile mountain mound burger bun lump puddle", pill: "sausage hotdog capsule bread baguette loaf burrito cucumber pickle bean potato sock tongue finger pillow scarf blanket noodle",
  tube: "tunnel pipe hose telescope scope", wedge: "triangle slice cheese ramp arrow", coil: "spring slinky snake worm spiral tangle noodle spaghetti pasta curl",
  blade: "sword knife dagger saber katana scalpel machete razor cleaver scissor scissors", axe: "hatchet tomahawk", spike: "thorn needle tooth fang claw quill dart cactus tusk stinger", hook: "cane anchor crowbar",
  barrel: "cannon gun bazooka blaster launcher rifle pistol muzzle keg drum", gear: "cog saw sawblade", wheel: "tire tyre", bottle: "flask vial ketchup sauce perfume wine beer shampoo soda",
  cup: "mug glass bucket pot coffee tea jar", spoon: "ladle shovel spatula paddle", fork: "trident rake pitchfork", bell: "alarm gong", trumpet: "horn megaphone speaker saxophone tuba kazoo bugle vuvuzela",
  propeller: "fan blender windmill helicopter drone", fish: "trout shark salmon tuna whale dolphin piranha sardine cod goldfish", bird: "duck goose chicken eagle pigeon seagull parrot owl penguin turkey swan crow rooster hen pterodactyl",
  bee: "wasp hornet fly mosquito bug insect beetle butterfly moth", wing: "sail fin ear cape", leaf: "lettuce kale salad fern cabbage", flower: "daisy rose sunflower tulip petal", mushroom: "toadstool fungus", bone: "rib femur",
  skull: "skeleton ghost", tentacle: "octopus squid kraken arm vine", paw: "cat dog bear puppy kitten", hand: "fist glove punch slap palm", heart: "love", eye: "eyeball", mouth: "lips lip smile teeth grin scream", feather: "quill",
  star: "sparkle badge glitter", bolt: "lightning spark thunder zap electricity", flame: "fire torch explosion", drop: "tear raindrop water blood sauce slime chili pepper", snowflake: "snow ice frost", cloud: "smoke fart steam fog fluff foam wool puff bubblewrap sheep",
  crystal: "gem diamond ruby shard icicle", note: "music song playlist melody", book: "manual dictionary bible diary homework", boot: "shoe sock sneaker foot heel slipper", crown: "tiara", umbrella: "parasol parachute", hat: "cap helmet wizard gnome", banana: "boomerang moon",
};
const KIT = new Set<string>(SHAPES);
const BY_WORD = new Map<string, Shape>();
for (const [shape, words] of Object.entries(CLOSEST) as [Shape, string][]) for (const w of words.split(" ")) if (!BY_WORD.has(w)) BY_WORD.set(w, shape);

/** Shapes so plain that a better one is worth swapping in. */
const PLAIN = new Set<Shape>(["ball", "box", "rod", "cone", "disc", "pill", "tube", "dome", "wedge", "pyramid", "ring", "eye", "coil"]);

export function shapeOf(word: string): Shape | undefined {
  if (KIT.has(word)) return word as Shape;
  const one = singular(word);
  return KIT.has(one) ? (one as Shape) : (BY_WORD.get(word) ?? BY_WORD.get(one));
}

/** If the idea itself is something the kit draws well, like a duck, the body should be that and not a plain ball. */
export function iconFor(idea: string): Shape | undefined {
  const shape = shapeOf(idea.split(" ").at(-1) ?? "");
  return shape && !PLAIN.has(shape) ? shape : undefined;
}
export const isPlain = (shape: Shape) => PLAIN.has(shape);
