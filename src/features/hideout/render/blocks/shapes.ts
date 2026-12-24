import type { Vec3 } from "../../protocol.ts";
import type { ParsedState } from "./block-state.ts";
import { aimed, alongAxis, bothSides, box, cross, cube, decal, faced, facingTurn, post, rows, shifted, spun, wallDecal } from "./boxes.ts";
import { bedColor, materialTexture } from "./names.ts";
import { boxFace, type FaceName, type Quad, rotated, turnedY, UNCULLED } from "./quad.ts";

type Props = ParsedState["props"];
type Shape = (props: Props, name: string) => Quad[];

const SIDES: FaceName[] = ["north", "east", "south", "west"];

const slab: Shape = ({ type }, name) => {
  const skin = materialTexture(name);
  if (type === "double") return cube(skin);
  return type === "top" ? box([0, 8, 0], [16, 16, 16], skin) : box([0, 0, 0], [16, 8, 16], skin);
};

const STEP_QUARTERS: Record<string, [number, number][]> = {
  straight: [[0, 0], [1, 0]],
  outer_left: [[0, 0]],
  outer_right: [[1, 0]],
  inner_left: [[0, 0], [1, 0], [0, 1]],
  inner_right: [[0, 0], [1, 0], [1, 1]],
};

const stairs: Shape = ({ facing, half, shape = "straight" }, name) => {
  const skin = materialTexture(name);
  const [base, step] = half === "top" ? [8, 0] : [0, 8];
  const quarters = STEP_QUARTERS[shape] ?? STEP_QUARTERS.straight;
  const steps =
    quarters.length > 1
      ? [box([0, step, 0], [16, step + 8, 8], skin), ...quarters.slice(2).map(([x, z]) => box([x * 8, step, z * 8], [x * 8 + 8, step + 8, 16], skin))]
      : quarters.map(([x, z]) => box([x * 8, step, z * 8], [x * 8 + 8, step + 8, z * 8 + 8], skin));
  return faced([...box([0, base, 0], [16, base + 8, 16], skin), ...steps.flat()], facing);
};

const arms = (props: Props, arm: (side: FaceName, value: string) => Quad[]): Quad[] =>
  SIDES.flatMap((side, turn) => (props[side] && props[side] !== "false" && props[side] !== "none" ? turnedY(arm(side, props[side]), turn) : []));

const fence: Shape = (props, name) => {
  const skin = name === "nether_brick_fence" ? "nether_bricks" : materialTexture(name);
  const rails = () => [...box([7, 12, 0], [9, 15, 6], skin), ...box([7, 6, 0], [9, 9, 6], skin)];
  return [...post(4, 0, 16, skin), ...arms(props, rails)];
};

const wall: Shape = (props, name) => {
  const skin = materialTexture(name);
  const arm = (_: FaceName, height: string) => box([5, 0, 0], [11, height === "tall" ? 16 : 14, 8], skin);
  return [...(props.up === "false" ? [] : post(8, 0, 16, skin)), ...arms(props, arm)];
};

const pane = (skin: string, edge: string): Shape => (props) => [
  ...post(2, 0, 16, { side: skin, end: edge }),
  ...arms(props, () => box([7, 0, 0], [9, 16, 7], { side: skin, end: edge })),
];

const gate: Shape = ({ facing, open, in_wall }, name) => {
  const skin = materialTexture(name);
  const posts = [...box([0, 5, 7], [2, 16, 9], skin), ...box([14, 5, 7], [16, 16, 9], skin)];
  const leaf = [...box([2, 6, 7], [14, 9, 9], skin), ...box([2, 12, 7], [14, 15, 9], skin), ...box([6, 9, 7], [10, 12, 9], skin)];
  const swung = [0, 14].flatMap((x) => [...box([x, 6, 1], [x + 2, 9, 7], skin), ...box([x, 12, 1], [x + 2, 15, 7], skin), ...box([x, 9, 1], [x + 2, 12, 3], skin)]);
  const quads = [...posts, ...(open === "true" ? swung : leaf)];
  return faced(in_wall === "true" ? shifted(quads, [0, -3, 0]) : quads, facing);
};

const door: Shape = ({ facing, half, hinge, open }, name) => {
  const skin = `${name}_${half === "upper" ? "top" : "bottom"}`;
  const swing = open === "true" ? (hinge === "right" ? 3 : 1) : 0;
  return turnedY(box([0, 0, 13], [16, 16, 16], skin), facingTurn(facing) + swing);
};

const trapdoor: Shape = ({ facing, half, open }, name) => {
  if (open === "true") return faced(box([0, 0, 13], [16, 16, 16], name), facing);
  return half === "top" ? box([0, 13, 0], [16, 16, 16], name) : box([0, 0, 0], [16, 3, 16], name);
};

const flameOf = (name: string, lit?: string): string => {
  if (lit === "false") return "torch";
  if (name.startsWith("soul")) return "soul_flame";
  if (name.startsWith("redstone")) return "redstone_flame";
  return name.startsWith("copper") ? "copper_flame" : "flame";
};

const torch: Shape = ({ lit }, name) => [...post(2, 0, 8, "torch"), ...post(2.4, 8, 10.5, flameOf(name, lit))];

const wallTorch: Shape = (props, name) =>
  faced(shifted(rotated(torch(props, name), 0, -22.5, [0.5, 0, 0.5]), [0, 3.5, 6.5]), props.facing);

const lantern: Shape = ({ hanging }, name) => {
  const light = name.startsWith("soul") ? "soul_lantern_light" : name.includes("copper") ? "copper_lantern_light" : "lantern_light";
  const lift = hanging === "true" ? 1 : 0;
  const chain = hanging === "true" ? post(1.5, 10, 16, "lantern") : post(2, 9, 11, "lantern");
  return [
    ...post(6, lift + 1, lift + 6.4, light),
    ...post(6.6, lift, lift + 1, "lantern"),
    ...post(6.6, lift + 6.4, lift + 7.4, "lantern"),
    ...post(4, lift + 7.4, lift + 9, "lantern"),
    ...chain,
  ];
};

const CANDLES: [number, number, number][][] = [
  [[8, 8, 6]],
  [[6, 7, 5], [10, 9, 6]],
  [[6, 6, 5], [10, 7, 6], [7, 11, 3]],
  [[5, 6, 5], [10, 5, 6], [6, 11, 3], [11, 10, 5]],
];

const candleAt = (skin: string, lit: boolean, x: number, z: number, bottom: number, height: number): Quad[] => [
  ...post(2, bottom, bottom + height, skin, x, z),
  ...(lit ? post(1, bottom + height, bottom + height + 2, "flame", x, z) : post(0.5, bottom + height, bottom + height + 1, "coal_block", x, z)),
];

const candle: Shape = ({ candles = "1", lit }, name) =>
  CANDLES[Number(candles) - 1].flatMap(([x, z, height]) => candleAt(name === "candle" ? "candle" : name, lit === "true", x, z, 0, height));

const cake: Shape = ({ bites = "0" }) =>
  box([1 + Number(bites) * 2, 0, 1], [15, 8, 15], { side: "cake_side", up: "cake_top", down: "cake_side" });

const candleCake: Shape = ({ lit }, name) => [...cake({}, name), ...candleAt(name.replace(/_?candle_cake/, "_candle").replace(/^_/, ""), lit === "true", 8, 8, 8, 6)];

const bed: Shape = ({ facing, part }, name) => {
  const [blanket, frame] = [bedColor(name), "bed_wood"];
  const legs = (z: number) => [...post(3, 0, 3, frame, 1.5, z), ...post(3, 0, 3, frame, 14.5, z)];
  const mattress = box([0, 3, 0], [16, 5, 16], frame);
  if (part === "head") return faced([...legs(1.5), ...mattress, ...box([0, 5, 8], [16, 9, 16], blanket), ...box([0, 5, 0], [16, 8, 8], "white_wool"), ...box([2, 8, 1.5], [14, 9.6, 7], "pillow")], facing);
  return faced([...legs(14.5), ...mattress, ...box([0, 5, 0], [16, 9, 16], blanket)], facing);
};

const CHEST_SPAN: Record<string, [number, number]> = { left: [1, 16], right: [0, 15] };

const chest: Shape = ({ facing, type = "single" }, name) => {
  const kind = name.startsWith("ender") ? "ender_chest" : "chest";
  const side = name.includes("copper") ? materialTexture(name.replace(/_chest$/, "").replace(/^copper$/, "copper_block")) : `${kind}_side`;
  const [left, right] = CHEST_SPAN[type] ?? [1, 15];
  const latch = type === "left" ? [15, 16] : type === "right" ? [0, 1] : [7, 9];
  return faced(
    [...box([left, 0, 1], [right, 9.6, 15], side), ...box([left, 10, 1], [right, 14, 15], side), ...box([left + 0.4, 9.6, 1.4], [right - 0.4, 10, 14.6], "coal_block"), ...box([latch[0], 7, 0], [latch[1], 11, 1], kind === "chest" ? "iron_block" : "emerald_block")],
    facing,
  );
};

const signBoard = (skin: string, bottom: number) => box([0, bottom, 7], [16, bottom + 8, 9], skin);

const standingSign: Shape = ({ rotation }, name) => {
  const skin = materialTexture(name);
  return spun([...signBoard(skin, 8.5), ...post(1.6, 0, 8.5, skin)], rotation);
};

const wallSign: Shape = ({ facing }, name) => faced(shifted(signBoard(materialTexture(name), 4.5), [0, 0, 6.6]), facing);

const hangingBoard = (name: string) => [
  ...box([1, 0, 7], [15, 10, 9], materialTexture(name)),
  ...[3, 13].flatMap((x) => post(1, 10, 16, "iron_block", x)),
];

const hangingSign: Shape = ({ rotation }, name) => spun(hangingBoard(name), rotation);

const wallHangingSign: Shape = ({ facing }, name) => faced([...hangingBoard(name), ...box([0, 14, 6], [16, 16, 10], materialTexture(name))], facing);

const bannerCloth = (name: string) => box([1, -12, 6.6], [15, 15, 7.4], name.replace(/_(wall_)?banner$/, "_wool"));

const standingBanner: Shape = ({ rotation }, name) =>
  spun([...shifted(bannerCloth(name), [0, 13, 2.2]), ...post(1.4, 0, 28, "oak_planks"), ...box([1, 27.4, 7.3], [15, 28.6, 8.7], "oak_planks")], rotation);

const wallBanner: Shape = ({ facing }, name) => faced(shifted([...bannerCloth(name), ...box([1, 14.6, 6.4], [15, 16, 8], "oak_planks")], [0, 0, 7]), facing);

const HEADS: Record<string, string> = { dragon: "dragon", creeper: "creeper", zombie: "zombie", piglin: "piglin", player: "player", wither_skeleton: "wither_skeleton", skeleton: "skeleton" };

const headBox = (name: string) => {
  const kind = Object.keys(HEADS).find((key) => name.startsWith(key)) ?? "player";
  const eye = (x: number) => box([x, 3.4, 11.9], [x + 1.8, 5, 12.15], "coal_block");
  return [...box([4, 0, 4], [12, 8, 12], kind), ...eye(5), ...eye(9.2)];
};

const head: Shape = ({ rotation }, name) => spun(headBox(name), String(Number(rotation ?? 0) + 8));
const wallHead: Shape = ({ facing }, name) => faced(shifted(turnedY(headBox(name), 2), [0, 4, 4]), facing);

const pressed = (props: Props, height: number) => (props.powered === "true" || Number(props.power ?? 0) > 0 ? height / 2 : height);

const pressurePlate: Shape = (props, name) => box([1, 0, 1], [15, pressed(props, 1), 15], materialTexture(name));

const attached = (quads: Quad[], { face, facing }: Props): Quad[] => {
  if (face === "wall") return aimed(quads, facing);
  return face === "ceiling" ? faced(aimed(quads, "down"), facing) : faced(quads, facing);
};

const button: Shape = (props, name) => attached(box([5, 0, 6], [11, pressed(props, 2), 10], materialTexture(name)), props);

const lever: Shape = (props) =>
  attached([...box([5, 0, 4], [11, 3, 12], "cobblestone"), ...rotated(box([7, 1, 7], [9, 11, 9], "oak_planks"), 0, props.powered === "true" ? -40 : 40, [0.5, 0.06, 0.5])], props);

const RAIL_TURN: Record<string, number> = { east_west: 1, ascending_east: 1, ascending_west: 3, ascending_south: 2 };

const rail: Shape = ({ shape = "north_south" }, name) => {
  const flat = decal(name, 1);
  if (!shape.startsWith("ascending")) return turnedY(flat, RAIL_TURN[shape] ?? 0);
  const slope = flat.map((quad) => ({ ...quad, corners: quad.corners.map(([x, y, z]): Vec3 => [x, y + 1 - z, z]) }));
  return turnedY(bothSides(slope), RAIL_TURN[shape] ?? 0);
};

const snow: Shape = ({ layers = "1" }) => box([0, 0, 0], [16, Number(layers) * 2, 16], "snow");

const oriented = (props: Props, skins: { side: string; end?: string; front: string }): Quad[] => {
  const { facing = "north" } = props;
  const end = skins.end ?? skins.side;
  if (facing === "up" || facing === "down") return aimed(cube({ side: skins.side, up: skins.front, down: end }), facing);
  return faced(cube({ side: skins.side, end, north: skins.front }), facing);
};

const oven = (name: string): Shape => (props) => oriented(props, { side: name, front: `${name}_front${props.lit === "true" ? "_on" : ""}` });

const pillar = (side: string, end: string): Shape => ({ axis }) => alongAxis(cube({ side, end }), axis);

const log: Shape = (props, name) => {
  const end = /(log|stem|bamboo_block)$/.test(name) ? `${name}_top` : name;
  return pillar(name, end)(props, name);
};

const covered = (top: string, side: string, bottom = "dirt"): Shape => ({ snowy }) =>
  cube({ up: snowy === "true" ? "snow" : top, side: snowy === "true" ? "grass_block_snow" : side, down: bottom });

const lowered = (top: string, side: string): Shape => () => box([0, 0, 0], [16, 15, 16], { up: top, side, down: "dirt" });

const layered = (props: Props, texture: string): Quad[] =>
  (["down", "up", ...SIDES] as FaceName[]).filter((side) => props[side] === "true").flatMap((side) => wallDecal(side, texture));

const vines = (texture: string): Shape => (props) => {
  const quads = layered(props, texture);
  return quads.length ? quads : wallDecal("north", texture);
};

const potted: Shape = (_, name) => {
  const plant = name.replace(/_bush$/, "_plant").replace("flowering_azalea", "azalea");
  const pot = [...box([5, 0, 5], [11, 6, 11], { side: "flower_pot", up: "dirt" })];
  if (name === "flower_pot") return pot;
  if (name === "cactus") return [...pot, ...post(4, 6, 16, "cactus_side")];
  return [...pot, ...shifted(cross(PLANT_TEXTURES[plant] ?? plant), [0, 5, 0])];
};

const pistonBase: Shape = ({ facing, extended }) =>
  aimed([...box([0, 0, 0], [16, 12, 16], "furnace"), ...(extended === "true" ? [] : box([0, 12, 0], [16, 16, 16], "oak_planks"))], facing);

const pistonHead: Shape = ({ facing }) => aimed([...box([0, 12, 0], [16, 16, 16], "oak_planks"), ...post(4, -4, 12, "oak_planks")], facing);

const cauldron: Shape = ({ level = "3" }, name) => {
  const filling: Record<string, string> = { water_cauldron: "water", lava_cauldron: "lava", powder_snow_cauldron: "powder_snow" };
  const walls = [
    ...box([0, 3, 0], [16, 16, 2], "cauldron"),
    ...box([0, 3, 14], [16, 16, 16], "cauldron"),
    ...box([0, 3, 2], [2, 16, 14], "cauldron"),
    ...box([14, 3, 2], [16, 16, 14], "cauldron"),
    ...box([2, 3, 2], [14, 4, 14], "cauldron"),
    ...[2, 14].flatMap((x) => [2, 14].flatMap((z) => post(4, 0, 3, "cauldron", x, z))),
  ];
  const surface = filling[name] ? shifted(box([2, 0, 2], [14, 6 + Number(level) * 3, 14], { up: filling[name] }), [0, 0, 0]) : [];
  return [...walls, ...surface];
};

const hopper: Shape = ({ facing }) => [
  ...box([0, 10, 0], [16, 16, 16], { side: "hopper", down: "hopper" }),
  ...box([2, 11, 2], [14, 11.2, 14], { up: "coal_block" }),
  ...[0, 1, 2, 3].flatMap((turn) => turnedY(box([0, 15.9, 0], [16, 16, 2], "hopper"), turn)),
  ...post(8, 4, 10, "hopper"),
  ...(facing && facing !== "down" ? faced(box([6, 4, 0], [10, 8, 4], "hopper"), facing) : post(4, 0, 4, "hopper")),
];

const anvil: Shape = ({ facing }) =>
  turnedY([...post(12, 0, 4, "anvil"), ...box([4, 4, 5], [12, 5, 11], "anvil"), ...box([6, 5, 4], [10, 10, 12], "anvil"), ...box([3, 10, 0], [13, 16, 16], "anvil")], facingTurn(facing));

const campfire: Shape = ({ facing, lit }, name) => {
  const logs = [...box([1, 0, 0], [5, 4, 16], "oak_log"), ...box([11, 0, 0], [15, 4, 16], "oak_log"), ...box([0, 3, 1], [16, 7, 5], "oak_log"), ...box([0, 3, 11], [16, 7, 15], "oak_log")];
  return faced([...logs, ...box([5, 0, 0], [11, 1, 16], "coal_block"), ...(lit === "false" ? [] : shifted(cross(name.startsWith("soul") ? "soul_fire" : "fire"), [0, 2, 0]))], facing);
};

const shelf: Shape = ({ facing }, name) => faced([...box([0, 0, 13], [16, 16, 16], name), ...box([0, 0, 11], [16, 4, 13], name), ...box([0, 12, 11], [16, 16, 13], name)], facing);

const lectern: Shape = ({ facing, has_book }) =>
  faced(
    [...box([0, 0, 0], [16, 2, 16], "oak_planks"), ...box([4, 2, 4], [12, 13, 12], "bookshelf"), ...rotated([...box([0, 12, 3], [16, 16, 16], "oak_planks"), ...(has_book === "true" ? box([2, 16, 5], [14, 17, 14], "paper") : [])], 0, 22.5, [0.5, 0.8, 0.5])],
    facing,
  );

const bell: Shape = ({ facing, attachment }) =>
  faced([...post(6, 6, 13, "bell"), ...post(8, 4, 6, "bell"), ...(attachment === "floor" ? [...box([0, 0, 6], [2, 16, 10], "furnace"), ...box([14, 0, 6], [16, 16, 10], "furnace"), ...box([2, 13, 7], [14, 15, 9], "oak_planks")] : post(2, 13, 16, "oak_planks"))], facing);

const grindstone: Shape = (props) => attached([...box([4, 4, 2], [12, 16, 14], "grindstone"), ...box([2, 0, 6], [4, 13, 10], "oak_planks"), ...box([12, 0, 6], [14, 13, 10], "oak_planks")], props);

const brewingStand: Shape = () => [
  ...post(2, 0, 14, "gold_block"),
  ...box([9, 0, 5], [15, 2, 11], "cobblestone"),
  ...box([1, 0, 1], [7, 2, 7], "cobblestone"),
  ...box([1, 0, 9], [7, 2, 15], "cobblestone"),
  ...post(3, 2, 7, "light_blue_stained_glass", 12, 8),
];

const composter: Shape = ({ level = "0" }) => [
  ...[0, 1, 2, 3].flatMap((turn) => turnedY(box([0, 0, 0], [16, 16, 2], "composter_side"), turn)),
  ...box([2, 0, 2], [14, 2 + Number(level) * 1.7, 14], { up: "podzol" }),
];

const scaffolding: Shape = () => [
  ...box([0, 14, 0], [16, 16, 16], { side: "scaffolding", up: "scaffolding", down: "scaffolding" }),
  ...[1, 15].flatMap((x) => [1, 15].flatMap((z) => post(2, 0, 14, "bamboo_stalk", x, z))),
];

const diode: Shape = ({ facing, powered }) =>
  faced([...box([0, 0, 0], [16, 2, 16], { up: "smooth_stone", side: "smooth_stone" }), ...[4, 11].flatMap((z) => post(2, 2, 6, powered === "true" ? "redstone_flame" : "torch", 8, z))], facing);

const chain: Shape = ({ axis }, name) => alongAxis(post(2.4, 0, 16, name === "iron_chain" || name === "chain" ? "lantern" : materialTexture(name.replace(/_chain$/, "_block")).replace(/^(exposed|weathered|oxidized)_copper_block$/, "$1_copper")), axis);

const rod: Shape = ({ facing }, name) => {
  if (name === "end_rod") return aimed([...post(4, 0, 1, "purpur_block"), ...post(2, 1, 16, "end_rod")], facing);
  const skin = name.replace(/lightning_rod$/, "copper").replace(/^copper$/, "copper_block");
  return aimed([...post(2, 0, 12, skin), ...post(4, 12, 16, skin)], facing);
};

const cluster: Shape = ({ facing }, name) => aimed(cross(name === "ice_crystal" ? "icicle" : name), facing);

const spike: Shape = ({ vertical_direction }, name) => (vertical_direction === "down" ? cross(name) : aimed(cross(name), "down")).map((quad) => ({ ...quad, normal: [0, 1, 0] }));

const eggs = (skin: string, spots: [number, number, number, number][]) => (count: number) =>
  spots.slice(0, count).flatMap(([x, z, width, height]) => post(width, 0, height, skin, x, z));

const turtleEggs = eggs("turtle_egg", [[7, 7, 5, 7], [12, 5, 4, 5], [11, 11, 4, 4], [4, 12, 3, 4]]);
const pickles = eggs("sea_pickle", [[8, 8, 4, 6], [4, 4, 4, 5], [12, 5, 4, 7], [5, 12, 4, 4]]);

const cocoa: Shape = ({ facing, age = "0" }) => {
  const size = 4 + Number(age) * 2;
  return faced(box([8 - size / 2, 12 - size - 1, 1], [8 + size / 2, 12, 1 + size], "cocoa"), facing);
};

const bamboo: Shape = ({ leaves }) => [...post(3, 0, 16, "bamboo_stalk"), ...(leaves === "large" || leaves === "small" ? cross("bamboo_sapling") : [])];

const dripleaf: Shape = ({ facing }) => faced([...bothSides(decal("dripleaf", 15)), ...post(2, 0, 15, "dripleaf_stem", 8, 12)], facing);

const statue: Shape = ({ facing }, name) => {
  const skin = name.replace(/_golem_statue$/, "").replace(/^copper$/, "copper_block");
  return faced([...post(4, 0, 4, skin, 6, 8), ...post(4, 0, 4, skin, 10, 8), ...box([4, 4, 5], [12, 9, 11], skin), ...box([3.5, 9, 4], [12.5, 15, 12], skin), ...post(1, 15, 18, skin), ...post(3, 18, 20, skin)], facing);
};

const crop: Shape = ({ age = "7" }, name) => {
  if (name === "wheat") return rows(Number(age) > 4 ? "wheat" : "wheat_young");
  return rows(Number(age) > 1 ? name : "wheat_young");
};

const PLANT_TEXTURES: Record<string, string> = {
  azalea_plant: "azalea_plant",
  bamboo: "bamboo_sapling",
  kelp_plant: "kelp",
  weeping_vines_plant: "weeping_vines",
  twisting_vines_plant: "twisting_vines",
  pitcher_crop: "pitcher_plant",
  torchflower_crop: "torchflower",
  melon_stem: "stem",
  pumpkin_stem: "stem",
  attached_melon_stem: "stem",
  attached_pumpkin_stem: "stem",
  big_dripleaf_stem: "dripleaf_stem",
};

const TALL = /^(sunflower|lilac|rose_bush|peony|tall_grass|large_fern|pitcher_plant|tall_seagrass)$/;

const plant: Shape = ({ half }, name) => {
  if (TALL.test(name) && half === "lower") return cross(name === "large_fern" || name === "tall_grass" || name === "tall_seagrass" ? name : "dripleaf_stem");
  return cross(PLANT_TEXTURES[name] ?? name);
};

const cobweb: Shape = () => cross("cobweb");
const caveVines: Shape = ({ berries }) => cross(berries === "true" ? "cave_vines_lit" : "cave_vines");

const daylight: Shape = () => box([0, 0, 0], [16, 6, 16], { side: "oak_planks", up: "daylight_detector_top" });
const portalFrame: Shape = ({ eye }) => [...box([0, 0, 0], [16, 13, 16], { side: "end_stone", up: "end_portal_frame_top", down: "end_stone" }), ...(eye === "true" ? post(8, 13, 16, "emerald_block") : [])];
const conduit: Shape = () => box([5, 5, 5], [11, 11, 11], "conduit");
const pot: Shape = () => [...post(14, 0, 14, "decorated_pot"), ...post(6, 14, 16, "decorated_pot"), ...post(8, 16, 17, "decorated_pot")];
const chorus: Shape = (props) => [...post(8, 4, 12, "chorus_plant"), ...arms(props, () => box([4, 4, 0], [12, 12, 4], "chorus_plant")), ...(props.up === "true" ? post(8, 12, 16, "chorus_plant") : []), ...(props.down === "true" ? post(8, 0, 4, "chorus_plant") : [])];
const azaleaBush: Shape = (_, name) => [...box([0, 8, 0], [16, 16, 16], name === "azalea" ? "azalea_leaves" : "flowering_azalea_leaves"), ...post(3, 0, 8, "oak_log")];
const beacon: Shape = () => [...cube("glass"), ...box([3, 3, 3], [13, 13, 13], "sea_lantern"), ...box([2, 0.2, 2], [14, 3, 14], "obsidian")];
const tripwireHook: Shape = ({ facing }) => faced([...box([6, 1, 14], [10, 9, 16], "oak_planks"), ...box([7, 5, 10], [9, 7, 14], "iron_block")], facing);
const redstone: Shape = () => decal("redstone_wire");
const creakingHeart: Shape = ({ axis }) => alongAxis(cube({ side: "pale_oak_log", end: "resin" }), axis);
const shelfMushroom: Shape = ({ facing }) => faced([...box([2, 9, 9], [14, 11, 16], "brown_mushroom_block"), ...box([5, 4, 11], [12, 6, 16], "brown_mushroom_block")], facing);

const fixed = (quads: Quad[]): Shape => () => quads;

const SHAPES: [RegExp, Shape][] = [
  [/^chiseled_bookshelf$/, (props) => oriented(props, { side: "oak_planks", front: "bookshelf" })],
  [/^bookshelf$/, fixed(cube({ side: "bookshelf", end: "oak_planks" }))],
  [/_slab$/, slab],
  [/_stairs$/, stairs],
  [/_fence$/, fence],
  [/_fence_gate$/, gate],
  [/_wall$/, wall],
  [/^glass_pane$/, pane("glass", "glass")],
  [/_stained_glass_pane$/, (props, name) => pane(name.replace(/_pane$/, ""), name.replace(/_pane$/, ""))(props, name)],
  [/_bars$/, (props, name) => pane(name, "iron_block")(props, name)],
  [/_trapdoor$/, trapdoor],
  [/_door$/, door],
  [/_pressure_plate$/, pressurePlate],
  [/_button$/, button],
  [/^lever$/, lever],
  [/_wall_hanging_sign$/, wallHangingSign],
  [/_hanging_sign$/, hangingSign],
  [/_wall_sign$/, wallSign],
  [/_sign$/, standingSign],
  [/_wall_banner$/, wallBanner],
  [/_banner$/, standingBanner],
  [/_wall_(skull|head)$/, wallHead],
  [/_(skull|head)$/, (props, name) => (name === "piston_head" ? pistonHead(props, name) : head(props, name))],
  [/_bed$/, bed],
  [/wall_torch$/, wallTorch],
  [/torch$/, torch],
  [/^(soul_|.*copper_)?lantern$/, lantern],
  [/candle_cake$/, candleCake],
  [/candle$/, candle],
  [/^cake$/, cake],
  [/chest$/, chest],
  [/campfire$/, campfire],
  [/_shelf$/, shelf],
  [/_chain$|^chain$/, chain],
  [/(end|lightning)_rod$/, rod],
  [/_golem_statue$/, statue],
  [/(rail)$/, rail],
  [/^snow$/, snow],
  [/_carpet$/, (_, name) => box([0, 0, 0], [16, 1, 16], name === "moss_carpet" ? "moss_carpet" : name === "pale_moss_carpet" ? "pale_moss_block" : name.replace("_carpet", "_wool"))],
  [/^ladder$/, ({ facing }) => faced(bothSides([boxFace("north", [0, 0, 14.6], [16, 16, 16], "ladder")]), facing)],
  [/^vine$/, vines("vine")],
  [/^(glow_lichen|sculk_vein|resin_clump)$/, (props, name) => vines(name)(props, name)],
  [/^(lily_pad|pink_petals|wildflowers|leaf_litter|frogspawn|tripwire)$/, (props, name) => faced(decal(name, name === "pink_petals" || name === "wildflowers" ? 2 : 0.5), props.facing)],
  [/^redstone_wire$/, redstone],
  [/^(repeater|comparator)$/, diode],
  [/^(furnace|smoker|blast_furnace)$/, (props, name) => oven(name)(props, name)],
  [/^(dispenser|dropper)$/, (props, name) => oriented(props, { side: "furnace", front: `${name}_front` })],
  [/^observer$/, (props) => oriented(props, { side: "observer", front: "observer_front" })],
  [/^(carved_pumpkin|jack_o_lantern)$/, (props, name) => oriented(props, { side: "pumpkin_side", end: "pumpkin_top", front: name })],
  [/^(pumpkin|melon|cactus|tnt)$/, (props, name) => (name === "cactus" ? post(14, 0, 16, { side: "cactus_side", end: "cactus_top" }) : cube({ side: `${name}_side`, end: `${name}_top` }))],
  [/^(bee_nest|beehive)$/, (props, name) => oriented(props, { side: `${name}_side`, front: `${name}_front` })],
  [/^(sticky_)?piston$/, pistonBase],
  [/^barrel$/, ({ facing }) => aimed(cube({ side: "barrel_side", end: "barrel_top" }), facing)],
  [/^crafting_table$/, fixed(cube({ side: "crafting_table_side", up: "crafting_table_top", down: "oak_planks" }))],
  [/^(cartography|fletching|smithing)_table$/, (_, name) => cube({ side: "table_side", up: `${name}_top`, down: "dark_oak_planks" })],
  [/^loom$/, (props) => oriented(props, { side: "table_side", front: "loom_side" })],
  [/^jukebox$/, fixed(cube({ side: "jukebox_side", end: "jukebox_top" }))],
  [/^enchanting_table$/, fixed(box([0, 0, 0], [16, 12, 16], { side: "enchanting_table_side", up: "enchanting_table_top", down: "obsidian" }))],
  [/^stonecutter$/, ({ facing }) => faced([...box([0, 0, 0], [16, 9, 16], "furnace"), ...bothSides([boxFace("south", [1, 9, 0], [15, 16, 8], "iron_bars")])], facing)],
  [/^(calibrated_)?sculk_sensor$|^sculk_shrieker$/, fixed(box([0, 0, 0], [16, 8, 16], "sculk"))],
  [/cauldron$/, cauldron],
  [/^hopper$/, hopper],
  [/anvil$/, anvil],
  [/^lectern$/, lectern],
  [/^bell$/, bell],
  [/^grindstone$/, grindstone],
  [/^brewing_stand$/, brewingStand],
  [/^composter$/, composter],
  [/^scaffolding$/, scaffolding],
  [/^daylight_detector$/, daylight],
  [/^end_portal_frame$/, portalFrame],
  [/^conduit$/, conduit],
  [/^decorated_pot$/, pot],
  [/^chorus_plant$/, chorus],
  [/^(flowering_)?azalea$/, azaleaBush],
  [/^beacon$/, beacon],
  [/^tripwire_hook$/, tripwireHook],
  [/^creaking_heart$/, creakingHeart],
  [/^shelf_mushroom$/, shelfMushroom],
  [/^(turtle_egg)$/, ({ eggs: count = "1" }) => turtleEggs(Number(count))],
  [/^sea_pickle$/, ({ pickles: count = "1" }) => pickles(Number(count))],
  [/^sniffer_egg$/, fixed(post(13, 0, 16, "sniffer_egg"))],
  [/^dragon_egg$/, fixed([...post(14, 0, 8, "dragon_egg"), ...post(10, 8, 13, "dragon_egg"), ...post(5, 13, 16, "dragon_egg")])],
  [/^heavy_core$/, fixed(post(8, 0, 8, "heavy_core"))],
  [/^dried_ghast$/, fixed(post(10, 0, 10, "ghast"))],
  [/^cocoa$/, cocoa],
  [/^bamboo$/, bamboo],
  [/^big_dripleaf$/, dripleaf],
  [/^(amethyst_cluster|(large|medium|small)_amethyst_bud|ice_crystal)$/, cluster],
  [/^(pointed_dripstone|icicle|sulfur_spike)$/, spike],
  [/^(wheat|carrots|potatoes|beetroots|nether_wart)$/, crop],
  [/^cobweb$/, cobweb],
  [/^cave_vines/, caveVines],
  [/^nether_portal$/, ({ axis }) => turnedY(box([0, 0, 6], [16, 16, 10], { north: "nether_portal", south: "nether_portal" }), axis === "z" ? 1 : 0)],
  [/^(end_portal|end_gateway)$/, fixed(box([0, 0, 0], [16, 12, 16], { up: "end_portal" }))],
  [/^(soul_)?fire$/, (_, name) => rows(name)],
  [/^grass_block$/, covered("grass_block_top", "grass_block_side")],
  [/^(podzol|mycelium)$/, (props, name) => covered(name, `${name}_side`)(props, name)],
  [/^(crimson|warped)_nylium$/, (_, name) => cube({ up: name, side: `${name}_side`, down: "netherrack" })],
  [/^farmland$/, lowered("farmland", "dirt")],
  [/^dirt_path$/, lowered("dirt_path", "dirt_path_side")],
  [/^(red_)?sandstone$/, (_, name) => cube({ side: name, end: `${name}_top` })],
  [/^(hay_block|bone_block)$/, (props, name) => pillar(`${name}_side`, `${name}_top`)(props, name)],
  [/^basalt$/, pillar("basalt", "basalt_top")],
  [/^(quartz|purpur|calcite)_pillar$/, (props, name) => pillar(name, `polished_${name.split("_")[0]}`)(props, name)],
  [/^(redstone_lamp|(.*_)?copper_bulb)$/, ({ lit }, name) => cube(lit === "true" ? `${name}_on` : name)],
  [/^(.*_)?(log|stem|wood|hyphae)$|^(stripped_)?bamboo_block$/, (props, name) => (/^(attached_)?(melon|pumpkin)_stem$/.test(name) ? plant(props, name) : log(props, name))],
  [/^spawner$|^trial_spawner$/, fixed(cube("spawner"))],
  [/^magma_block$|^honeycomb_block$/, (_, name) => cube(name.replace("_block", ""))],
  [/^(honey|slime)_block$/, (_, name) => [...cube(name.split("_")[0]), ...box([3, 3, 3], [13, 13, 13], name.split("_")[0])]],
];

export function shapeOf({ name, props }: ParsedState): Quad[] | null {
  for (const [rule, shape] of SHAPES) if (rule.test(name)) return shape(props, name);
  return null;
}

export const plantShape: Shape = plant;
export const pottedShape: Shape = potted;
export const fallbackBox = (name: string): Quad[] => box([1, 0, 1], [15, 14, 15], name).map((quad) => ({ ...quad, side: UNCULLED }));
