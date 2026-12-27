import { boostSaid, gearBoost } from "./boosts";
import { cleanShout, ideaKey, singular } from "./idea";
import { moveRecipe, twistOnMove } from "./moves";
import { soundsLikePower } from "./scene";
import { atMe, misfires } from "./temper";
import { wish } from "./wish";

/**
 * Is it an attack at all? "Rasengan", "baseball bat" and "throw a piano" are. "Rabbit", "lock" and "hello" are not: nothing
 * appears, and the breath is wasted. The word alone decides whenever it can, so both browsers and the server agree at
 * once. Only what is left as "unsure" costs a question to the AI.
 */
export type Sense = "valid" | "nonsense" | "unsure";

const set = (words: string) => new Set(words.split(/\s+/).filter(Boolean));
const phrases = (list: string) => new RegExp(`\\b(${list.split(/,\s*/).map((p) => p.trim()).filter(Boolean).join("|")})\\b`);

/** Attacks everybody knows from games, films and anime, and things that are only a weapon with both words. */
const FAMOUS = phrases(`
  falling stars?, rasengan, rasen ?shuriken, chidori, raikiri, amaterasu, susanoo?, tsukuyomi, shinra tensei, chibaku tensei, edo tensei, tailed beast, sharingan, ninjutsu, taijutsu, genjutsu, \\w*jutsu,
  kame ?hame ?ha, galick gun, final flash, big bang attack, special beam cannon, makankosappo, destructo dis[ck], kienzan, masenko, genki ?dama, spirit bomb, death ball, solar flare, kaio ?ken,
  getsuga, getsuga ten[sc]h?o, bankai, shikai, zanpakuto, cero, gomu gomu, gum gum, gear (second|third|fourth|fifth|two|three|four|five), hiken, santoryu, haki, jajanken,
  serious punch, one punch, detroit smash, plus ultra, unlimited void, infinite void, malevolent shrine, hollow purple, black flash, domain expansion, reversal red, lapse blue, hinokami kagura, zoltraak,
  (water|thunder|flame|sun|wind|beast|moon|stone|mist|insect) breathing, za warudo, ^the world$, star platinum, (ora ?){2\\,}, (muda ?){2\\,}, emerald splash, killer queen, road ?roller,
  hadou?ken, shoryuken, tatsumaki, psycho crusher, falcon punch, pk (fire|thunder|freeze|starstorm), fatality, finish him, get over here, omnislash, limit break,
  fira(ga)?, blizza(ga|ra), thund(aga|ara), ultima, fus ro dah, dragon slave, eldritch blast, magic missile, power word kill, vicious mockery, hyper beam, hydro pump, solar beam, volt tackle, draco meteor,
  excalibur, mjolnir, mjollnir, stormbreaker, gungnir, masamune, muramasa, keyblade, kusanagi, zangetsu, tessaiga, dracarys, valyrian steel, glamdring, bfg( 9000)?, (blue|red|green) shell, bullet bill, bob ?omb,
  avada kedavra, crucio, sectumsempra, expelliarmus, stupefy, expecto patronum, bombarda, confringo, incendio, petrificus totalus, impedimenta,
  force (choke|lightning|push), light ?saber, death star, order 66, (infinity|thanos) (gauntlet|snap), batarang, web shooter, repulsor, hulk smash, kryptonite, pocket sand,
  \\w+ (army|horde), (army|horde) of \\w+, run over, (car|train|plane|truck|bus) crash, kraken, godzilla, king kong, t rex, tyrannosaurus, cerberus, leviathan, hydra, golem, minotaur, electric chair, quick ?sand,
  monster truck, frying pan, (steel|folding|wrestling) chair, golf club, hockey stick, pool cue, rolling pin, broken (bottle|glass), bo staff, wooden stake, stink bomb,
  frozen (fish|trout|salmon|tuna|turkey|chicken|ham|leg of lamb), pie in the face, own medicine, tidal wave, banana peel, giant (foot|fist|hand|boot)
`.replace(/\{2\\,\}/g, "{2}"));

/** Harmless things that borrow a dangerous word. They are taken out before anybody looks for an attack, so an "ice cream bomb" is still a bomb. */
const HARMLESS = new RegExp(phrases(`
  ice ?creams?, ice (cubes?|tea|coffee|skat\\w+|rinks?|hockey|lolly|box|water|bucket), iced tea, snow ?(man|men|globe|angel|day|white|flake|board|shoes?|cone)s?, fire ?(trucks?|engines?|drills?|stations?|places?|fly|flies|fighters?|m[ae]n|wood|alarms?|exits?|escape|extinguisher|department),
  camp ?fires?, fire ?works? (show|display), fruit punch, punch (bowl|lines?|cards?), hole punch, kick ?(off|starter|scooter|stand|ball)s?, side ?kicks?, strike a pose, (lucky|labou?r|hunger) strike, bowling strike,
  bath ?bombs?, photo ?(bomb|shoot|shot)s?, shot glass(es)?, flu shots?, screen ?shots?, snap ?shots?, hit (songs?|singles?|show), greatest hits, gun show, top gun, nail (polish|file|clipper)s?, hot glue,
  bow ?ties?, rain ?bows?, hair ?bows?, arrow keys?, cross ?words?( puzzles?)?, pass ?words?, sword ?fish, butter ?(fly|flies|cup|milk), axe body spray, hair ?(cuts?|spray|clips?), short ?cuts?, cold cuts?, cookie cutters?, clip art,
  rock (music|bands?|stars?|songs?|concerts?|garden|climbing|candy|and roll|n roll), pop rocks, rocket (science|scientist|salad), stone (age|washed), brick (house|layer), boxing day, chop ?sticks?, pork chops?, karaoke,
  chess clubs?, night ?clubs?, book clubs?, fan clubs?, club (sandwich|soda|house|membership)(es)?, fruit bats?, bat ?mobile, hammer ?(time|head)?locks?, hammocks?, power (nap|point|outage|cord|plant|bank|strip)s?,
  hot (dogs?|sauce|chocolate|tub|potato|spring)s?, salvation army, spring (break|cleaning|rolls?|time|flowers?|onions?), (mattress|bed) springs?, water (bottles?|melons?|park|slide|lily|fall|color|cooler|glass|bill)s?, light ?(bulb|house|switch|weight)s?, traffic lights?, flash ?(light|card|back|mob)s?,
  wind ?(chimes?|ow|shield|sock|sur\\w+)s?, brain ?storm(ing|s)?, storm (drain|window)s?, thunder ?cats?, electric (guitar|car|bill|toothbrush|kettle|blanket|scooter|bike|piano)s?, magnetic poetry, magic (tricks?|show|kingdom|marker|eraser|8 ball|eight ball|school bus)s?,
  shadow puppets?, ghost ?(writer|town|story)s?, spirit (animal|week|level)s?, soul (food|mate|music)s?, blood (type|test|pressure|bank|orange|donation)s?, sun ?(glasses|screen|day|shine|flower|tan|rise|set|hat|roof)s?, moon ?(light|walk|cake|pie)s?, star ?(bucks|fish|fruit|wars movie|trek),
  dark (chocolate|mode|horse|roast), poison ivy league, french kiss, kiss cam, crash (course|test dumm\\w+|pad)s?, killer (outfit|app|smile|joke)s?, bear (hugs?|with me), teddy ?bears?, gummy (bears?|worms?), beer pong, cat ?(nap|walk|nip|suit|fish)s?, dog ?(house|walk|park|food|bone)s?, cat food, bird ?(house|bath|feeder|seed)s?,
  bull ?(frog|seye|dog)s?, lion king, tiger ?(lily|balm), panda express, rubber ?(ducks?|bands?|stamps?), throw (pillow|blanket|rug)s?, (throw|throwing) (a |an |the |my |some )?(birthday |surprise |big )?(party|tantrum|fit|shade)s?, throw (it )?(away|up|out), throw in the towel, (toss|flip) (a |the )?(coin|salad|pancake)s?,
  dragon ?(fruit|fly|flies|boat)s?, coin toss(es)?, (cough|rain|water|tear|eye|gum|lemon|snow) ?drops?, drop ?(box|down|out)s?, falling (asleep|in love|leaves|star)s?, (tourist|speed|mouth) traps?, launch ?(party|pad|date)s?, shell ?(fish|pasta|necklace)s?, sea ?shells?, taco shells?, egg ?shells?, energy (bill|crisis|sector)s?,
  (swim|bathing|business|birthday|wedding|dinner|law|track) ?suits?, blast from the past, having a blast, burn(t|ing)? (toast|calories|out), heart ?burn, sun ?burns?, slow burn, war (movie|and peace)s?, star wars, domain names?, reality (tv|shows?), virtual reality,
  death and taxes, dead ?(line|pan)s?, bucket list, whip(ped)? cream, whipping cream, acid (reflux|jazz|wash), gas (station|bill|pump|money)s?, laser (tag|printer|pointer|eye surgery)s?, mistletoe, arm ?chairs?, body ?(lotion|wash|spray|pillow)s?,
  beat ?(box\\w*|les), heart ?beats?, knife and fork, butter kni(fe|ves), tooth ?(pick|paste|brush)(s|es)?, pick ?up truck, bite ?size, sound ?(track|check|cloud)s?, air ?(bag|port|plane|pods?|fryer|conditioner|conditioning|line|mail)s?, tank tops?, fish tanks?, gas tanks?, think tanks?, septic tanks?,
  hook ?up, coat hooks?, crochet hooks?, ping pong, saw ?dust, see ?saws?, jig ?saws?( puzzles?)?, chain (letter|store)s?, club penguin, needle ?(work|point), pine needles?, knitting needles?, hello world
`).source, "g");

/** One of these is enough, whatever stands next to it: weapons, blows, and words for destroying something. */
const STRONG = set(`
  punch jab uppercut haymaker slap backhand kick dropkick roundhouse headbutt stomp slam smash smack whack wallop clobber thump pummel bash bludgeon tackle suplex chokeslam piledriver powerbomb strangle choke
  stab slash slice cleave impale skewer sever decapitate behead cut chop gouge shoot shot snipe snipping blast bomb explode explosion explosive detonate detonation kaboom obliterate annihilate annihilation destroy destruction destroyer demolish demolition
  disintegrate vaporize kill murder slay slayer slaughter massacre assassinate assassin crush wreck trample maul bite claw scratch sting whip lash hit strike attack assault ambush bombard bombardment barrage volley
  pinch poke wedgie noogie tickle headlock armlock chokehold voodoo crusher basher
  burn incinerate ignite electrocute zap fry melt scorch combust combustion erupt eruption beatdown takedown knockout ko death doom apocalypse armageddon annihilator
  throw hurl fling lob chuck yeet drown suffocate crucify stake gore ram  trap spike shrapnel
  sword katana knife dagger machete scythe sickle axe ax hatchet tomahawk cleaver saber sabre rapier cutlass blade bayonet broadsword longsword greatsword claymore mace flail morningstar nunchuck nunchuk nunchaku club bat baton truncheon
  quarterstaff crowbar pitchfork trident spear javelin lance halberd pike harpoon glaive polearm slingshot catapult trebuchet ballista crossbow longbow bow arrow boomerang knuckle hammer sledgehammer warhammer mallet scalpel
  gun pistol rifle shotgun revolver uzi minigun musket sniper bullet cannon cannonball howitzer mortar artillery turret bazooka rpg rocket missile torpedo grenade dynamite tnt c4 molotov landmine nuke nuclear warhead ak47 glock blunderbuss
  taser tazer flamethrower blowtorch chainsaw sawblade shuriken kunai blowgun guillotine boulder anvil meteor meteorite asteroid comet bulldozer steamroller tank warship battleship gunship railgun laser blaster phaser lightsaber
  fire flame flaming fireball inferno hellfire wildfire lava magma lightning thunder thunderbolt acid poison poisonous toxic toxin venom venomous plasma napalm radiation earthquake quake tornado hurricane cyclone tsunami avalanche landslide volcano blizzard
  dragon stampede sharknado barbed karate judo jiujitsu taekwondo wrestling boxing krav
`);
/** New compounds end in what they are: "warblade", "icepunch", "deathgun". */
const ENDS = /\w(sword|gun|bomb|blade|punch|kick|slash|strike|blast|hammer|smash|fist|spear|axe|shot|cannon)$/;

/** By itself an element is an attack too. Next to a thing it is only a hint: an "ice sofa" may be anything. */
const ELEMENTAL = set("water ice snow frost frozen wind storm air earth electric electricity shadow darkness dark light holy magic magical sonic energy psychic gravity void chaos cosmic arcane spirit steam sand mud blood");
/** Sounds like trouble, but does not say what happens. The AI decides, and without the AI these get the benefit of the doubt. */
const HINT = set(`
  swarm angry evil killer deadly lethal fatal cursed curse haunted demon demonic devil satanic zombie vampire werewolf monster beast mutant rabid feral savage brutal vicious violent ferocious bloodthirsty furious wrath rage fury revenge vengeance
  flying falling drop dropping launch launching toss spiky spiked sharp razor jagged thorn thorny atomic hell infernal ultimate finisher finishing technique spell hex jinx sorcery ritual necromancy summon battle war fight combat warrior ninja samurai
  gladiator army horde beam wave ray pulse surge trebuchet weapon explosives rampage havoc carnage chaos pain agony torture torment beat beating break broken breaker shatter rip tear squash flatten squeeze push shove pull grab grapple
  power force energy orb vortex rift portal dimension galaxy cosmic nova eclipse nightmare plague disease virus infection stink stinky rotten boiling scalding molten freezing blinding deafening crash collision collapse avalanche rain shower
  chain chains wrench shovel stick staff rod fork scissors scissor saw drill needle dart fang talon horn tusk fist elbow knee hook jaw rock stone brick pipe pole
`);

/** Animals do nothing by being named. They have to be let loose, be angry, or come as a crowd. */
const ANIMAL = set(`
  rabbit bunny hare dog puppy cat kitten kitty hamster mouse rat guinea gerbil squirrel chipmunk beaver otter badger skunk raccoon fox wolf coyote hyena bear panda koala lion tiger leopard panther cheetah jaguar lynx puma cougar
  horse pony donkey mule zebra giraffe elephant rhino rhinoceros hippo hippopotamus camel llama alpaca cow bull ox buffalo bison goat ram sheep lamb pig boar hog deer elk moose reindeer antelope gazelle kangaroo wombat wallaby platypus sloth monkey ape gorilla
  chimp chimpanzee baboon orangutan bat bird duck duckling goose chicken hen rooster turkey pigeon seagull parrot owl eagle hawk falcon vulture crow raven sparrow robin peacock penguin swan flamingo ostrich pelican stork woodpecker hummingbird
  fish goldfish trout salmon tuna cod sardine shark whale dolphin seal walrus piranha eel stingray jellyfish octopus squid crab lobster shrimp clam oyster starfish seahorse turtle tortoise frog toad newt salamander lizard gecko iguana chameleon crocodile alligator
  snake python cobra viper bee wasp hornet ant termite fly mosquito beetle ladybug butterfly moth caterpillar cricket grasshopper locust cockroach spider tarantula scorpion centipede worm snail slug flea tick leech hedgehog porcupine armadillo dinosaur raptor velociraptor
  trex hound unicorn mammoth critter animal pet insect bug
`);
const STINGS = /\b(bees|wasps|hornets|fire ants|locusts|piranhas|scorpions|velociraptors|raptors)\b/;
const LOOSE = set("release unleash unleashed sic loose angry mad evil killer rabid wild feral hungry starving savage vicious ferocious bloodthirsty furious raging zombie vampire mutant demon demonic hell laser army horde pack flock herd plague invasion swarm charging charge attacking");

/** Everyday things and small talk. When a shout holds nothing else, it is no attack, and nobody has to ask the AI. */
const PLAIN = set(`
  lock key door doorbell doorknob window wall floor ceiling roof house home room kitchen bathroom bedroom garage garden yard fence gate stairs stair elevator hallway attic basement chimney furniture table chair sofa couch bed pillow blanket mattress desk shelf bookshelf cupboard cabinet wardrobe
  drawer closet lamp candle carpet rug curtain mirror clock watch vase picture painting frame poster plant flower tree grass leaf bush cactus rose tulip daisy sunflower seed fridge refrigerator freezer oven stove microwave toaster kettle blender dishwasher dryer vacuum iron fan heater radiator
  magnet plate bowl cup mug glass bottle jar can box bag basket bucket pot pan lid spoon teaspoon napkin towel tissue soap shampoo sponge mop broom toothbrush toothpaste comb brush toilet sink bath bathtub shower paper pen pencil eraser ruler marker crayon notebook book page letter envelope stamp card
  folder calendar stapler tape glue string rope ribbon button zipper cloth shirt tshirt pants jeans trouser shorts skirt dress sock shoe boot slipper sandal hat cap scarf glove mitten jacket coat sweater hoodie pajama underwear belt tie suit vest sunglasses glasses ring necklace bracelet earring purse wallet
  backpack suitcase umbrella phone telephone smartphone laptop computer keyboard monitor screen printer tablet camera television tv radio speaker headphone charger battery cable plug remote robot internet wifi website email app software video game gaming music song guitar piano violin flute trumpet drum bagpipe
  kazoo ukulele harmonica saxophone band concert movie film show theater ticket party birthday wedding holiday christmas easter halloween weekend vacation
  car truck bus van taxi train tram subway bicycle bike motorcycle scooter boat ship ferry canoe airplane plane helicopter tire wheel road street bridge tunnel highway parking traffic airport station map compass
  food bread toast butter cheese egg milk yogurt cream cake cookie pie donut doughnut muffin cupcake brownie pancake waffle candy chocolate lollipop marshmallow jelly jam honey sugar salt pepper sauce ketchup mustard mayo mayonnaise soup salad sandwich burger hamburger hotdog pizza pasta noodle spaghetti
  rice taco burrito sushi steak bacon sausage ham meat baguette bagel croissant fries popcorn chip pretzel cereal oatmeal nut peanut almond apple banana orange lemon lime grape strawberry blueberry raspberry cherry peach pear plum mango pineapple watermelon melon coconut kiwi avocado tomato potato carrot
  onion garlic cucumber lettuce cabbage broccoli spinach corn pea bean pumpkin mushroom pickle olive juice soda cola tea latte wine beer smoothie milkshake icing frosting
  toy doll teddy puzzle lego ball balloon kite yoyo marble dice chess football soccer basketball baseball tennis golf volleyball hockey swimming running walking dancing dance yoga gym skateboard
  school classroom teacher student homework exam test university college office work job meeting paperwork spreadsheet report invoice receipt money coin dollar euro cash bank shop store shopping supermarket mall market restaurant cafe hotel hospital library museum church park zoo
  farm beach island mountain hill valley forest jungle desert river lake pond ocean sea sky cloud sun moon star planet rainbow weather summer winter autumn spring morning afternoon evening night today tomorrow yesterday monday tuesday wednesday thursday friday saturday sunday january february march april june july
  august september october november december time day week month year hour minute second
  mom mum mommy dad daddy mother father parent sister brother aunt uncle grandma grandmother grandpa grandfather cousin baby child kid boy girl man woman person friend neighbor neighbour king queen prince princess farmer baker chef waiter plumber clown pirate snowman gnome fairy angel
  head face hair eye ear nose mouth lip tooth tongue neck shoulder arm hand finger thumb leg foot toe belly tummy back skin heart brain
  hello hi hey hiya yo bye goodbye thanks thank welcome sorry please yes yeah yep no nope nah okay ok maybe sure what who where when why how which wow oops hmm um uh lol haha testing check mic microphone word words name nice good bad happy sad funny silly boring weird stupid pretty beautiful ugly cute
  wet dry grand soft warm cool fluffy fuzzy furry clean dirty empty full round square wooden plastic metal leather cotton wool rubber cardboard
  go come click press look see watch listen hear say said tell talk speak read write draw paint play stop start wait open close turn put take get give make made do did does done have has had want need like love hate know think feel eat drink cook sit stand walk talk sing wear buy sell find lose win try help work call
  is are am was were be been being will would can could should shall may might must dont cant wont isnt im youre its thats lets let us we you they he she them him her it i me my mine your yours our their his hers this that these those there here
  a an the and or but if so then than of to in on at by for from with without about into onto over under up down out off again just really very too also not now new old more most much many few lot some any every all none one two three four five six seven eight nine ten
  big bigger small little tiny huge giant gigantic enormous large massive long short tall fat thin red blue green yellow purple pink orange black white brown grey gray gold golden silver shiny regular normal super mega ultra mini
  thing stuff something anything everything nothing somebody someone anybody nobody idea story joke riddle question answer reason problem trouble news secret surprise dream wish plan rule number letter color colour shape size line circle triangle
`);
/** Boosts and moves know these words, but alone they are only a thing or an animal. */
const ONLY_THINGS = set("spring balloon jaw kangaroo hedgehog porcupine chameleon twin triplet");
/** Words for powers that also have a quiet life. One of them needs company: "shadow realm", "heavenly realm". */
const SOFT = /\b(dream|tear|pause|heavenly|universe|multiverse|infinite|unlimited|the world|expansion|realm|divine|portal|summon|summoning|prison|dimensional)\b/g;
const IN_THE_FACE = /\b(in|on|to|at|into|onto|over) (the |your |his |her |their |its |my rivals )?(face|head|skull|stomach|gut|teeth|jaw|throat)\b/;
const DROPPED = set("falling drop dropping dropped launch launching launched toss tossing flying");
const SPELL = /\b(spell|curse|hex|ritual|technique|dart|ray)\b/;
const KIND = /\b(kiss|pat|smile|mask|makeup|hat|cream|massage|cuddle)\b/;

/** Little words that say nothing about the thing itself. */
const LITTLE = set("a an the my your his her their some of on in at to it him them you me i and with use cast now this that");

const tidy = (raw: string) => raw.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, " ").trim().slice(0, 90).trim();

/** "Stabbing", "stabbed" and "stabs" are all "stab". */
function said(word: string, words: Set<string>): boolean {
  const one = singular(word);
  if (words.has(word) || words.has(one)) return true;
  const stem = one.replace(/(ing|ed)$/, "");
  return stem !== one && stem.length > 1 && (words.has(stem) || words.has(`${stem}e`) || (stem.at(-1) === stem.at(-2) && words.has(stem.slice(0, -1))));
}

/**
 * Judges the words as they were said. Do not clean them first: cleanShout drops "throw a", and "throw a piano" is an
 * attack while "piano" is furniture.
 */
export function senseOf(raw: string): Sense {
  const all = tidy(raw);
  if (all.length < 2) return "nonsense";
  if (FAMOUS.test(all) || wish(all)) return "valid";
  if (atMe(all) && !boostSaid(raw)) return "nonsense";
  const rest = all.replace(HARMLESS, " ").replace(/\s+/g, " ").trim(), words = rest.split(" ").filter(Boolean), clean = cleanShout(rest);
  const plain = (w: string) => PLAIN.has(w) || PLAIN.has(singular(w)) || ANIMAL.has(singular(w)) || /^\d+$/.test(w);
  // "Fire truck" leaves nothing behind, "ice cream truck" only a truck.
  if ((rest !== all && words.every(plain)) || ONLY_THINGS.has(ideaKey(rest))) return "nonsense";
  if (boostSaid(clean) || (words.length > 1 && gearBoost(clean)) || moveRecipe(clean) || twistOnMove(clean)) return "valid";
  if (words.some((w) => STRONG.has(w) || (!PLAIN.has(w) && (said(w, STRONG) || ENDS.test(singular(w)))))) return "valid";
  const dreamy = clean.match(SOFT)?.length ?? 0;
  if (soundsLikePower(clean.replace(SOFT, " ")) || dreamy > 1 || (dreamy && words.some((w) => ELEMENTAL.has(w) || said(w, HINT)))) return "valid";
  if (STINGS.test(rest) || (words.some((w) => ANIMAL.has(singular(w))) && words.some((w) => LOOSE.has(w)))) return "valid";
  if (!KIND.test(rest) && words.length > 1 && (IN_THE_FACE.test(rest) || (words.some((w) => DROPPED.has(w)) && words.some((w) => !DROPPED.has(w) && !LITTLE.has(w))))) return "valid";
  // "Sleep" is a nap, a "sleep spell" may be an attack.
  if (misfires(all)) return SPELL.test(all) ? "unsure" : "nonsense";
  if (words.every((w) => ELEMENTAL.has(w) || LITTLE.has(w)) && words.some((w) => ELEMENTAL.has(w))) return "valid";
  if (hinted(raw)) return "unsure";
  return words.every(plain) ? "nonsense" : "unsure";
}
/** Is there at least a smell of an attack in it? For when the AI cannot be asked. */
export function hinted(raw: string): boolean {
  const words = tidy(raw).replace(HARMLESS, " ").split(" ");
  return words.some((w) => said(w, HINT) || ELEMENTAL.has(w)) || soundsLikePower(words.join(" "));
}
