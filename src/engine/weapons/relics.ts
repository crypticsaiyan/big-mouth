import { Box3, BufferAttribute, Vector3, type BufferGeometry } from "three";
import { ideaKey } from "../../../shared/idea";
import type { Recipe, Shape } from "../../../shared/recipe";
import { loadClay, pieces } from "../gfx/clay";
import { picture } from "../gfx/textures";

/**
 * Weapons and pieces cut from paintings (see art/paint.py). They arrive after the first frame.
 * Until then, and for every idea nobody painted, the forge builds from its own shapes.
 */
const whole = new Map<string, Relic>();
const SHEETS = ["relics", "relics2", "relics3"];

/** One whole object and the sheet its painting is on. */
export interface Relic {
  geometry: BufferGeometry;
  sheet: string;
}
let kit = new Map<string, BufferGeometry>();

/** Other ways people say the same thing. */
const ALIAS: Record<string, string> = {
  trout: "frozen_trout", magnet: "fridge_magnet", piano: "grand_piano", duck: "rubber_duck", spoon: "giant_spoon", hose: "fire_hose", battery: "car_battery", letter: "love_letter",
  "bee gun": "bee_cannon", bagpipe: "bagpipes", lunchbox: "lunch_box", longsword: "sword", hammer: "war_hammer", warhammer: "war_hammer", axe: "battle_axe", pan: "frying_pan", skillet: "frying_pan",
  rooster: "chicken", grenade: "bomb", missile: "rocket", bread: "baguette", truck: "monster_truck", kitten: "cat", tiger: "lion", panther: "lion", leopard: "lion", wolf: "dog", hound: "dog", puppy: "dog", bull: "cow", buffalo: "cow", pony: "horse", unicorn: "horse", stallion: "horse", ape: "gorilla", monkey: "gorilla", "king kong": "gorilla",
  "t rex": "dinosaur", trex: "dinosaur", rex: "dinosaur", tyrannosaurus: "dinosaur", raptor: "dinosaur", cobra: "snake", viper: "snake", python: "snake", alligator: "crocodile", croc: "crocodile", tarantula: "spider", wasp: "bee", hornet: "bee", kraken: "octopus", squid: "octopus", orca: "whale", mammoth: "elephant", grizzly: "bear", "polar bear": "bear",
  gun: "pistol", revolver: "pistol", handgun: "pistol", rifle: "machine_gun", minigun: "machine_gun", ak47: "machine_gun", "assault rifle": "machine_gun", laser: "laser_gun", raygun: "laser_gun", "ray gun": "laser_gun", blaster: "laser_gun",
  plane: "airplane", jet: "airplane", aeroplane: "airplane", chopper: "helicopter", motorbike: "motorcycle", bike: "motorcycle", locomotive: "train", taxi: "car", limousine: "car", bus: "train", mower: "lawnmower", "lawn mower": "lawnmower", vacuum: "vacuum_cleaner", hoover: "vacuum_cleaner", trolley: "shopping_cart", trebuchet: "catapult",
  lance: "spear", javelin: "spear", harpoon: "spear", "samurai sword": "katana", knife: "dagger", pitchfork: "trident", sickle: "scythe", longbow: "bow", "bow and arrow": "bow", "ninja star": "shuriken", "throwing star": "shuriken", teddy: "teddy_bear", melon: "watermelon", hamburger: "burger", cheeseburger: "burger", sausage: "hot_dog", hotdog: "hot_dog",
  coffee: "coffee_cup", tea: "coffee_cup", mug: "coffee_cup", beer: "bottle", wine: "bottle", refrigerator: "fridge", tv: "television", bath: "bathtub", grimoire: "book", dictionary: "book", encyclopedia: "book", asteroid: "meteor", comet: "meteor", boulder: "meteor", rock: "meteor", android: "robot", phantom: "ghost", spirit: "ghost", granny: "grandma", grandmother: "grandma", lute: "guitar", "swarm of socks": "sock",
};

export async function loadRelics(): Promise<void> {
  const load = (name: string) => loadClay(name).catch(() => null);
  const [b, ...sheets] = await Promise.all([load("kit"), ...SHEETS.map(load)]);
  sheets.forEach((clay, i) => {
    if (!clay) return;
    const sheet = SHEETS[i]!;
    for (const suffix of ["", "_m"]) picture(`${sheet}${suffix}`, suffix !== "", true);
    for (const [name, geometry] of pieces(clay)) whole.set(ideaKey(name.replaceAll("_", " ")), { geometry, sheet });
  });
  for (const [said, name] of Object.entries(ALIAS)) {
    const relic = whole.get(ideaKey(name.replaceAll("_", " ")));
    if (relic && !whole.has(ideaKey(said))) whole.set(ideaKey(said), relic);
  }
  if (b) kit = pieces(b);
}

/**
 * The finished painting of this idea, if there is one. A twist in front keeps the painting: "wet sock" is still a sock.
 * Something made of something else is a new thing, so "dragon made of soup" gets built from parts.
 */
export function relicOf(recipe: Recipe): Relic | undefined {
  const key = ideaKey(recipe.name);
  const exact = whole.get(key);
  if (exact || /\b(of|with|made|from|on|in)\b/i.test(recipe.name)) return exact;
  const words = key.split(" ");
  if (words.length > 3) return undefined;
  return whole.get(words.slice(-2).join(" ")) ?? whole.get(words.at(-1)!);
}

const fitted = new Map<Shape, BufferGeometry>();

/** A painted piece stretched to the space its plain version takes up, so recipes keep their proportions. */
export function paintedPiece(shape: Shape, plain: () => BufferGeometry): BufferGeometry | undefined {
  const source = kit.get(shape);
  if (!source) return undefined;
  let g = fitted.get(shape);
  if (!g) {
    const box = (b: BufferGeometry) => new Box3().setFromBufferAttribute(b.getAttribute("position") as BufferAttribute);
    const want = box(plain()), have = box(source);
    const size = want.getSize(new Vector3()).divide(have.getSize(new Vector3()));
    g = source.clone();
    g.translate(...have.getCenter(new Vector3()).negate().toArray()).scale(...size.toArray()).translate(...want.getCenter(new Vector3()).toArray());
    g.userData.painted = true;
    fitted.set(shape, g);
  }
  return g;
}
