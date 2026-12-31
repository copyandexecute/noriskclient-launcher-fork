import { hash, mix, type Rgb, rgb, seededRandom, shade } from "./color.ts";
import { books, chestFront, door, drawers, machine, trapdoor } from "./doors.ts";
import { DYES, MATERIALS, WOODS } from "./palette.ts";
import * as pattern from "./patterns.ts";
import type { Pattern } from "./patterns.ts";
import * as sprite from "./sprites.ts";
import type { Tile } from "./tile.ts";

const M = MATERIALS;
const D = DYES;
const LEAF = rgb("5c9c3a");
const GRASS = rgb("79b34c");
const DRY = rgb("b9a263");
const SOUL = rgb("4fd9de");
const FLAME = rgb("f7a531");

const longestFirst = (names: string[]) => names.sort((a, b) => b.length - a.length);
const WOOD_NAMES = longestFirst(Object.keys(WOODS));
const DYE_NAMES = longestFirst(Object.keys(DYES));
const MATERIAL_NAMES = longestFirst(Object.keys(MATERIALS));

const startsWithWord = (name: string, word: string) => name === word || name.startsWith(`${word}_`);
const hasWord = (name: string, word: string) => `_${name}_`.includes(`_${word}_`);

export const woodOf = (name: string): string | undefined => WOOD_NAMES.find((wood) => startsWithWord(name, wood));
export const dyeOf = (name: string): string | undefined => DYE_NAMES.find((dye) => startsWithWord(name, dye));

function colorOf(name: string): Rgb {
  const material = MATERIAL_NAMES.find((known) => startsWithWord(name, known)) ?? MATERIAL_NAMES.find((known) => hasWord(name, known));
  if (material) return MATERIALS[material];
  const wood = woodOf(name);
  if (wood) return WOODS[wood].planks;
  const dye = dyeOf(name);
  if (dye) return DYES[dye];
  const random = seededRandom(hash(name));
  return [96 + random() * 80, 96 + random() * 70, 96 + random() * 80];
}

const grassSide = (soil: Rgb, top: Rgb) => pattern.sideWithTop(pattern.speckle(soil, 0.16), top);
const planted = (color: Rgb, height: number) => sprite.tufts(color, height);
const ore = (base: Pattern, color: Rgb) => pattern.sprinkled(base, color, 6);
const table = (top: Rgb) => pattern.framed(pattern.planks(top), WOODS.dark_oak.planks);

const EXACT: Record<string, Pattern> = {
  grass_block_top: pattern.speckle(M.grass, 0.13),
  grass_block_side: grassSide(M.dirt, M.grass),
  grass_block_snow: grassSide(M.dirt, M.snow),
  podzol_side: grassSide(M.dirt, M.podzol),
  mycelium_side: grassSide(M.dirt, M.mycelium),
  crimson_nylium: pattern.speckle(rgb("8a2126"), 0.16),
  crimson_nylium_side: grassSide(M.netherrack, rgb("8a2126")),
  warped_nylium: pattern.speckle(rgb("2a8577"), 0.16),
  warped_nylium_side: grassSide(M.netherrack, rgb("2a8577")),
  farmland: pattern.ribbed(M.farmland),
  dirt_path_side: grassSide(M.dirt, M.dirt_path),
  stone: pattern.smears(M.stone),
  smooth_stone: pattern.polished(rgb("a2a4a8"), 0.03),
  bedrock: pattern.cobbles(M.bedrock, -0.55),
  sand: pattern.speckle(M.sand, 0.07, 0.8),
  red_sand: pattern.speckle(M.red_sand, 0.08, 0.8),
  gravel: pattern.cobbles(M.gravel, -0.22),
  sandstone: pattern.layered(M.sandstone),
  sandstone_top: pattern.polished(M.sandstone, 0.05),
  red_sandstone: pattern.layered(M.red_sandstone),
  red_sandstone_top: pattern.polished(M.red_sandstone, 0.05),
  deepslate: pattern.smears(M.deepslate, 0.18),
  netherrack: pattern.cobbles(M.netherrack, -0.2),
  basalt: pattern.bark(M.basalt),
  basalt_top: pattern.rings(M.basalt, shade(M.basalt, -0.2)),
  smooth_basalt: pattern.smears(M.basalt, 0.1),
  snow: pattern.speckle(M.snow, 0.05),
  powder_snow: pattern.speckle(M.powder_snow, 0.04),
  ice: pattern.glass(M.ice, 170),
  frosted_ice: pattern.glass(M.frosted_ice, 170),
  brittle_ice: pattern.glass(M.frosted_ice, 170),
  packed_ice: pattern.smears(M.packed_ice, 0.12),
  blue_ice: pattern.smears(M.blue_ice, 0.14),
  obsidian: pattern.sprinkled(pattern.speckle(M.obsidian, 0.2), rgb("38265a"), 5),
  crying_obsidian: pattern.sprinkled(pattern.speckle(M.obsidian, 0.2), rgb("8a35ee"), 6),
  glowstone: pattern.sprinkled(pattern.cobbles(M.glowstone, -0.28), rgb("fff0b8"), 7),
  sea_lantern: pattern.lamp(M.sea_lantern, rgb("7fb0a8")),
  shroomlight: pattern.sprinkled(pattern.speckle(M.shroomlight, 0.18), rgb("ffd18a"), 6),
  redstone_lamp: pattern.framed(pattern.speckle(M.redstone_lamp, 0.2), rgb("4c2b1a")),
  redstone_lamp_on: pattern.framed(pattern.lamp(rgb("f3b75d")), rgb("6f4326")),
  magma: pattern.sprinkled(pattern.cobbles(M.magma, 0.5), rgb("4a1c10"), 6),
  water: pattern.speckle(M.water, 0.07, 0.3),
  lava: pattern.sprinkled(pattern.speckle(M.lava, 0.18, 0.3), rgb("ffd24a"), 5),
  bookshelf: books(WOODS.oak.planks),
  chiseled_bookshelf: books(WOODS.oak.planks),
  crafting_table_top: pattern.framed(pattern.cut(rgb("c08a55")), rgb("6d4a2a")),
  crafting_table_side: pattern.framed(pattern.planks(WOODS.oak.planks), rgb("7a5532")),
  furnace_front: machine(M.furnace, rgb("3a3030")),
  furnace_front_on: machine(M.furnace, rgb("ff8b2b")),
  smoker_front: machine(rgb("6d6055"), rgb("3a3030")),
  smoker_front_on: machine(rgb("6d6055"), rgb("ff8b2b")),
  blast_furnace_front: machine(rgb("61636b"), rgb("3a3030")),
  blast_furnace_front_on: machine(rgb("61636b"), rgb("ff8b2b")),
  dispenser_front: machine(M.furnace, rgb("25252a")),
  dropper_front: machine(M.furnace, rgb("25252a")),
  furnace: pattern.polished(M.furnace),
  smoker: pattern.polished(rgb("6d6055")),
  blast_furnace: pattern.polished(rgb("61636b")),
  observer: pattern.polished(M.observer),
  observer_front: machine(M.observer, rgb("b32a1f")),
  barrel_top: pattern.framed(pattern.planks(rgb("8f6a3e")), rgb("5f4427")),
  barrel_side: pattern.ribbed(rgb("8f6a3e")),
  loom_side: pattern.framed(pattern.weave(rgb("e0d9c8")), rgb("9b7a4d")),
  cartography_table_top: pattern.framed(pattern.speckle(rgb("e6dcb8"), 0.12), rgb("4f3620")),
  fletching_table_top: table(rgb("d8c78e")),
  smithing_table_top: pattern.framed(pattern.metal(rgb("4c4f57")), rgb("33353b")),
  table_side: pattern.framed(pattern.planks(rgb("8a6440")), rgb("4f3620")),
  jukebox_top: pattern.framed(pattern.speckle(rgb("5a3a28"), 0.12), M.jukebox),
  jukebox_side: pattern.framed(pattern.ribbed(M.jukebox), shade(M.jukebox, -0.2)),
  note_block: pattern.framed(pattern.speckle(M.noteblock, 0.1), shade(M.noteblock, -0.25)),
  target: pattern.rings(rgb("f0e6da"), rgb("d34a3f")),
  hay_block_top: pattern.rings(M.hay, shade(M.hay, -0.15)),
  hay_block_side: pattern.sprinkled(pattern.bark(M.hay), rgb("b0392c"), 2, 2),
  bone_block_top: pattern.rings(M.bone, shade(M.bone, -0.12)),
  bone_block_side: pattern.strippedWood(M.bone),
  melon_side: pattern.bark(M.melon),
  melon_top: pattern.speckle(M.melon, 0.14),
  pumpkin_side: pattern.bark(M.pumpkin),
  pumpkin_top: pattern.rings(M.pumpkin, shade(M.pumpkin, -0.2)),
  carved_pumpkin: pumpkinFace(rgb("4a2408")),
  jack_o_lantern: pumpkinFace(rgb("ffe27a")),
  cactus_side: pattern.bark(M.cactus),
  cactus_top: pattern.rings(shade(M.cactus, 0.2), M.cactus),
  tnt_side: pattern.sideWithTop(pattern.bark(M.tnt), M.tnt, 3),
  tnt_top: pattern.cobbles(M.tnt),
  sponge: pattern.sprinkled(pattern.speckle(M.sponge, 0.14), shade(M.sponge, -0.4), 7),
  bee_nest_front: pattern.sprinkled(pattern.layered(M.bee_nest), rgb("5a3a1c"), 2),
  bee_nest_side: pattern.layered(M.bee_nest),
  beehive_front: pattern.framed(pattern.planks(M.beehive), rgb("8a6638")),
  beehive_side: pattern.planks(M.beehive),
  honeycomb: pattern.bricks(M.honeycomb, 5, 4, shade(M.honeycomb, 0.4)),
  honey: pattern.glass(M.honey, 200),
  slime: pattern.glass(M.slime, 190),
  tinted_glass: pattern.glass(rgb("33303d"), 210),
  glass: pattern.glass(rgb("dcecf2"), 0),
  sculk: pattern.sprinkled(pattern.speckle(M.sculk, 0.2), rgb("2aa6b0"), 5, 2),
  sculk_vein: sprite.scattered(rgb("1f7f8a"), 14),
  scaffolding: pattern.framed(sprite.ladder(M.scaffolding), M.scaffolding, 1),
  chest_front: chestFront(M.chest),
  chest_side: pattern.framed(pattern.planks(M.chest), shade(M.chest, -0.3), 1),
  ender_chest_front: chestFront(M.ender_chest, rgb("58d3a8")),
  ender_chest_side: pattern.framed(pattern.speckle(M.ender_chest, 0.14), shade(M.ender_chest, -0.3), 1),
  bell: pattern.metal(M.bell),
  short_grass: planted(GRASS, 11),
  tall_grass: planted(GRASS, 16),
  fern: planted(rgb("5f9a44"), 13),
  large_fern: planted(rgb("5f9a44"), 16),
  short_dry_grass: planted(DRY, 8),
  tall_dry_grass: planted(DRY, 14),
  dead_bush: sprite.tufts(rgb("8f6638"), 13, 8),
  bush: sprite.bushy(rgb("6fa548")),
  red_shrub: sprite.bushy(rgb("b8453a")),
  firefly_bush: sprite.bushy(rgb("567f3c"), rgb("ffe67a")),
  sweet_berry_bush: sprite.bushy(rgb("3f7a45"), rgb("d52f35")),
  azalea_plant: sprite.bushy(rgb("6a9438")),
  seagrass: planted(rgb("3f9a54"), 13),
  tall_seagrass: planted(rgb("3f9a54"), 16),
  kelp: sprite.stalks(rgb("5d8a3a"), false),
  dandelion: sprite.flower(rgb("f7cf3a"), rgb("e39a1c")),
  golden_dandelion: sprite.flower(rgb("ffdf5e"), rgb("fff3b0")),
  torchflower: sprite.flower(rgb("f58a2a"), rgb("5fc7b0")),
  poppy: sprite.flower(rgb("dd3a31"), rgb("3a1a1c")),
  blue_orchid: sprite.flower(rgb("39b5f2"), rgb("e7f6ff")),
  allium: sprite.flower(rgb("b872e4"), rgb("d9a8f5")),
  azure_bluet: sprite.flower(rgb("eef2ea"), rgb("f3dc62")),
  oxeye_daisy: sprite.flower(rgb("f5f5f1")),
  cornflower: sprite.flower(rgb("4f7ff0"), rgb("2d3fa0")),
  wither_rose: sprite.flower(rgb("2b2620"), rgb("55483a")),
  lily_of_the_valley: sprite.bells(rgb("f6faf4")),
  open_eyeblossom: sprite.flower(rgb("f3813a"), rgb("ffd98a"), rgb("8b8f8a")),
  closed_eyeblossom: sprite.flower(rgb("8b8f8a"), rgb("5f6360"), rgb("8b8f8a")),
  cactus_flower: sprite.flower(rgb("ef6fa8")),
  spore_blossom: sprite.flower(rgb("ee7fc4"), rgb("f9d46a")),
  sunflower: sprite.flower(rgb("fbc42c"), rgb("5c3a1a")),
  lilac: sprite.bells(rgb("c78ad0")),
  rose_bush: sprite.bushy(LEAF, rgb("d8303a")),
  peony: sprite.bushy(LEAF, rgb("efb2dd")),
  pitcher_plant: sprite.flower(rgb("6f7fd8"), rgb("a7e0d0")),
  chorus_plant: pattern.speckle(M.chorus, 0.14),
  chorus_flower: pattern.sprinkled(pattern.speckle(rgb("9a79ab"), 0.14), rgb("e6d6ef"), 5),
  brown_mushroom: sprite.mushroom(M.brown_mushroom),
  red_mushroom: sprite.mushroom(M.red_mushroom, rgb("f4ece4")),
  crimson_fungus: sprite.mushroom(rgb("a02a24"), rgb("f0a13a")),
  warped_fungus: sprite.mushroom(rgb("1c9a86"), rgb("f0a13a")),
  crimson_roots: planted(rgb("a3262c"), 12),
  warped_roots: planted(rgb("1a9a86"), 12),
  nether_sprouts: planted(rgb("1a9a86"), 6),
  hanging_roots: sprite.hanging(rgb("a97c5c")),
  pale_hanging_moss: sprite.hanging(M.pale_moss),
  vine: sprite.hanging(rgb("4b8a35")),
  cave_vines: sprite.hanging(rgb("5d8a30")),
  cave_vines_lit: sprite.hanging(rgb("5d8a30"), rgb("f7a93a")),
  weeping_vines: sprite.hanging(rgb("8a1f22")),
  twisting_vines: sprite.hanging(rgb("1c8a80")),
  sugar_cane: sprite.stalks(rgb("92c25c")),
  bamboo_stalk: pattern.ribbed(rgb("7fa838")),
  wheat: sprite.tufts(rgb("d8bb50"), 15, 16),
  wheat_young: sprite.tufts(rgb("6fae3c"), 7, 14),
  carrots: sprite.bushy(rgb("5fa53a"), rgb("ee8a2a")),
  potatoes: sprite.bushy(rgb("5fa53a"), rgb("d6b35e")),
  beetroots: sprite.bushy(rgb("5fa53a"), rgb("a02c3c")),
  nether_wart: sprite.mushroom(rgb("a02024")),
  stem: sprite.stalks(rgb("8fa53a"), false),
  cocoa: pattern.speckle(rgb("a35f2c"), 0.14),
  lily_pad: sprite.lilyPad(rgb("3f8a35")),
  pink_petals: sprite.scattered(rgb("f4a9cf"), 16, rgb("fbd9ea")),
  wildflowers: sprite.scattered(rgb("f3d153"), 13, rgb("ffffff")),
  leaf_litter: sprite.scattered(rgb("9a5f2e"), 17),
  glow_lichen: sprite.scattered(rgb("7fae9c"), 15),
  resin_clump: sprite.scattered(M.resin, 9),
  frogspawn: sprite.scattered(rgb("8f8aa0"), 11, rgb("2b2733")),
  dripleaf: sprite.lilyPad(rgb("6d9a35")),
  dripleaf_stem: sprite.stalks(rgb("5f8a30"), false),
  small_dripleaf: sprite.bushy(rgb("6d9a35")),
  cobweb: sprite.web(),
  ladder: sprite.ladder(rgb("a5814f")),
  rail: sprite.rails(rgb("9c9c9c"), rgb("7a5a36")),
  powered_rail: sprite.rails(rgb("e5b63a"), rgb("7a5a36"), rgb("a5211a")),
  detector_rail: sprite.rails(rgb("9c9c9c"), rgb("7a5a36"), rgb("72727a")),
  activator_rail: sprite.rails(rgb("9c9c9c"), rgb("7a5a36"), rgb("c03325")),
  redstone_wire: sprite.scattered(rgb("d01d10"), 15),
  tripwire: sprite.scattered(rgb("cfd3d5"), 5),
  iron_bars: sprite.bars(rgb("9a9ca0")),
  spawner: pattern.framed(sprite.bars(rgb("33475c")), rgb("2b3c4e"), 1),
  fire: sprite.flames(FLAME, rgb("e0531a")),
  soul_fire: sprite.flames(SOUL, rgb("1f8f9a")),
  flame: pattern.speckle(rgb("ffd66b"), 0.16),
  soul_flame: pattern.speckle(rgb("7feff0"), 0.16),
  redstone_flame: pattern.speckle(rgb("ff4a2f"), 0.16),
  copper_flame: pattern.speckle(rgb("8ff28a"), 0.16),
  lantern_light: pattern.lamp(rgb("ffc45a"), rgb("8a5a2a")),
  soul_lantern_light: pattern.lamp(SOUL, rgb("24656a")),
  copper_lantern_light: pattern.lamp(rgb("9af291"), rgb("2f7a55")),
  end_rod: pattern.speckle(rgb("f3ece2"), 0.05),
  amethyst_cluster: sprite.crystals(M.amethyst, 14),
  large_amethyst_bud: sprite.crystals(M.amethyst, 10),
  medium_amethyst_bud: sprite.crystals(M.amethyst, 7),
  small_amethyst_bud: sprite.crystals(M.amethyst, 4),
  pointed_dripstone: sprite.spike(M.dripstone),
  icicle: sprite.spike(M.packed_ice),
  sulfur_spike: sprite.spike(M.sulfur),
  mangrove_roots: pattern.framed(sprite.ladder(WOODS.mangrove.bark), WOODS.mangrove.bark, 1),
  enchanting_table_top: pattern.framed(pattern.speckle(rgb("a8262c"), 0.12), rgb("3fd8d0")),
  enchanting_table_side: pattern.sideWithTop(pattern.speckle(M.obsidian, 0.2), rgb("a8262c"), 4),
  end_portal_frame_top: pattern.framed(pattern.speckle(M.end_portal, 0.2), rgb("5f8f78")),
  nether_portal: pattern.glass(rgb("8a3fe0"), 190),
  end_portal: pattern.sprinkled(pattern.speckle(rgb("0b1420"), 0.2), rgb("58d3c8"), 5, 2),
  cake_top: pattern.sprinkled(pattern.speckle(M.cake, 0.04), rgb("d6323a"), 4, 2),
  cake_side: pattern.sideWithTop(pattern.speckle(rgb("b06a3c"), 0.12), M.cake, 6),
  daylight_detector_top: pattern.framed(pattern.bricks(rgb("bfae8a"), 4, 4), rgb("8a6a44"), 1),
  composter_side: pattern.bark(M.composter),
  bed_wood: pattern.planks(WOODS.oak.planks),
  pillow: pattern.weave(rgb("eceff0")),
  copper_grate: pattern.framed(sprite.bars(M.copper), M.copper, 1),
  petrified_oak: pattern.planks(WOODS.oak.planks),
  cherry_leaves: pattern.leaves(WOODS.cherry.leaves, rgb("ffd9ea")),
  azalea_leaves: pattern.leaves(rgb("6a9438")),
  flowering_azalea_leaves: pattern.leaves(rgb("6a9438"), rgb("d873d0")),
  red_poplar_leaves: pattern.leaves(rgb("c8452f")),
  orange_poplar_leaves: pattern.leaves(rgb("e58a2c")),
  yellow_poplar_leaves: pattern.leaves(rgb("e8c33a")),
  moss_carpet: pattern.speckle(M.moss, 0.16),
  paper: pattern.speckle(rgb("efe6cf"), 0.05),
};

function pumpkinFace(glow: Rgb): Pattern {
  return (random) => {
    const tile = pattern.bark(M.pumpkin)(random);
    return tile.draw(["gg....gg", ".gg..gg.", "........", "g.gggg.g", "gggggggg", ".gg..gg."], { g: glow }, 4, 5);
  };
}

type Rule = [RegExp, (rest: string, name: string) => Pattern];

const isMetallic = (name: string) => /^(iron|copper|exposed|weathered|oxidized)/.test(name);

const BLOCK_METALS = /^(iron|gold|diamond|emerald|lapis|redstone|netherite|copper|exposed_copper|weathered_copper|oxidized_copper)(_block)?$/;

const RULES: Rule[] = [
  [/^(.+)_door_(top|bottom)$/, (rest, name) => door(colorOf(rest), name.endsWith("top"), isMetallic(rest))],
  [/^(.+)_trapdoor$/, (rest) => trapdoor(colorOf(rest), isMetallic(rest))],
  [/^(.+)_planks$/, (rest) => pattern.planks(WOODS[rest]?.planks ?? colorOf(rest))],
  [/^(.+)_mosaic$/, (rest) => pattern.bricks(colorOf(rest), 8, 4)],
  [/^stripped_(.+)_(?:log|stem|block)_top$/, (rest) => pattern.rings(woodColors(rest).planks, shade(woodColors(rest).planks, -0.1))],
  [/^stripped_(.+)_(?:log|stem|wood|hyphae|block)$/, (rest) => pattern.strippedWood(woodColors(rest).planks)],
  [/^(.+)_(?:log|stem)_top$/, (rest) => pattern.rings(woodColors(rest).planks, woodColors(rest).bark)],
  [/^birch_(?:log|wood)$/, () => pattern.birchBark(WOODS.birch.bark)],
  [/^(.+)_(?:log|wood|stem|hyphae)$/, (rest) => (rest === "mushroom" ? pattern.strippedWood(M.mushroom_stem) : pattern.bark(woodColors(rest).bark))],
  [/^bamboo_block(_top)?$/, () => pattern.ribbed(WOODS.bamboo.bark)],
  [/^(.+)_leaves$/, (rest) => pattern.leaves(woodColors(rest).leaves)],
  [/^(.+)_sapling$/, (rest) => sprite.bushy(woodColors(rest).leaves)],
  [/^mangrove_propagule$/, () => sprite.bushy(WOODS.mangrove.leaves)],
  [/^(.+)_shelf$/, (rest) => drawers(woodColors(rest).planks, 2)],
  [/^(.+)_tulip$/, (rest) => sprite.tulip(DYES[rest] ?? D.red)],
  [/^(.+)_wool$/, (rest) => pattern.weave(colorOf(rest))],
  [/^(.+)_concrete_powder$/, (rest) => pattern.speckle(shade(DYES[rest], 0.1), 0.1, 0.9)],
  [/^(.+)_concrete$/, (rest) => pattern.flat(DYES[rest] ?? colorOf(rest))],
  [/^(.+)_glazed_terracotta$/, (rest) => pattern.glazed(DYES[rest], mix(D.white, DYES[rest], 0.25), hash(rest))],
  [/^(.+)_terracotta$/, (rest) => pattern.speckle(mix(DYES[rest], M.terracotta, 0.42), 0.05)],
  [/^(.+)_stained_glass$/, (rest) => pattern.glass(DYES[rest], 135)],
  [/^(.+)_shulker_box$/, (rest) => pattern.framed(pattern.flat(DYES[rest] ?? M.purple_shulker), shade(DYES[rest] ?? M.purple_shulker, -0.12))],
  [/^(.+)_candle$/, (rest) => pattern.flat(DYES[rest] ?? M.candle)],
  [/^nether_gold_ore$/, () => ore(pattern.cobbles(M.netherrack, -0.2), M.gold)],
  [/^nether_quartz_ore$/, () => ore(pattern.cobbles(M.netherrack, -0.2), M.quartz)],
  [/^deepslate_(.+)_ore$/, (rest) => ore(pattern.smears(M.deepslate, 0.18), colorOf(rest))],
  [/^(.+)_ore$/, (rest) => ore(pattern.smears(M.stone), colorOf(rest))],
  [/^dead_.+_coral(_block)?$/, (_, name) => (name.endsWith("block") ? pattern.cobbles(M.dead_coral) : sprite.bushy(M.dead_coral))],
  [/^(.+_coral)_block$/, (rest) => pattern.cobbles(colorOf(rest), 0.3)],
  [/^(.+_coral)$/, (rest) => sprite.bushy(colorOf(rest))],
  [/^mossy_(.+)$/, (rest) => pattern.overgrown(recipeFor(rest), M.moss)],
  [/^cracked_(.+)$/, (rest) => pattern.cracked(recipeFor(rest), colorOf(rest))],
  [/^chiseled_(.+)$/, (rest) => pattern.chiseled(colorOf(rest))],
  [/^cobbled_(.+)$/, (rest) => pattern.cobbles(colorOf(rest))],
  [/^cobblestone$/, () => pattern.cobbles(M.stone)],
  [/^polished_basalt$/, () => pattern.strippedWood(shade(M.basalt, 0.12))],
  [/^(?:cut_)(.+)$/, (rest) => pattern.cut(colorOf(rest))],
  [/^((?:exposed|weathered|oxidized)_)cut_copper$/, (rest) => pattern.cut(colorOf(`${rest}copper`))],
  [/^((?:exposed|weathered|oxidized)_)chiseled_copper$/, (rest) => pattern.chiseled(colorOf(`${rest}copper`))],
  [/^((?:exposed|weathered|oxidized)_|)copper_grate$/, (rest) => pattern.framed(sprite.bars(colorOf(`${rest}copper`)), colorOf(`${rest}copper`), 1)],
  [/^((?:exposed|weathered|oxidized)_|)copper_bars$/, (rest) => sprite.bars(colorOf(`${rest}copper`))],
  [/^((?:exposed|weathered|oxidized)_|)copper_bulb(?:_on)?$/, (rest, name) => pattern.framed(name.endsWith("_on") ? pattern.lamp(rgb("ffcb6b")) : pattern.speckle(rgb("4c3526"), 0.1), colorOf(`${rest}copper`), 3)],
  [BLOCK_METALS, (rest) => pattern.metal(colorOf(rest))],
  [/^smooth_(.+)$/, (rest) => pattern.speckle(colorOf(rest), 0.035)],
  [/^(.+)_bricks$/, (rest) => (MATERIALS[`${rest}_brick`] || rest === "resin" ? pattern.bricks(colorOf(`${rest}_brick`), 8, 4) : pattern.bricks(colorOf(rest), 8, 8))],
  [/^bricks$/, () => pattern.bricks(M.brick, 8, 4, rgb("c6b1a1"))],
  [/^(.+)_tiles$/, (rest) => pattern.bricks(colorOf(rest), 8, 8)],
  [/^polished_(.+)$/, (rest) => pattern.polished(colorOf(rest))],
  [/^(purpur|quartz|calcite)_pillar$/, (rest) => pattern.strippedWood(colorOf(rest))],
  [/^purpur(_block)?$/, () => pattern.bricks(M.purpur, 8, 8)],
  [/^quartz_block(_side|_top)?$/, () => pattern.polished(M.quartz, 0.03)],
  [/^(raw_.+?)(?:_block)?$/, (rest) => pattern.cobbles(colorOf(rest))],
  [/^(ochre|verdant|pearlescent)_froglight/, (rest) => pattern.lamp(colorOf(`${rest}_froglight`), shade(colorOf(`${rest}_froglight`), -0.12))],
  [/^(granite|diorite|andesite|tuff|terracotta|dripstone)/, (rest) => pattern.speckle(MATERIALS[rest], 0.15, 0.6)],
];

function woodColors(name: string) {
  return WOODS[woodOf(name) ?? "oak"];
}

export function recipeFor(name: string): Pattern {
  if (EXACT[name]) return EXACT[name];
  for (const [rule, make] of RULES) {
    const match = rule.exec(name);
    if (match) return make(match[1] ?? "", name);
  }
  return pattern.speckle(colorOf(name), 0.13);
}

export function paintTexture(name: string): Tile {
  return recipeFor(name)(seededRandom(hash(name)));
}
