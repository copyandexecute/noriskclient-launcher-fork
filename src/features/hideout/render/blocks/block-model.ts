import type { BlockState } from "../../protocol.ts";
import { type ParsedState, parseState } from "./block-state.ts";
import { box, cube } from "./boxes.ts";
import { plainName } from "./names.ts";
import { FACES, type Quad } from "./quad.ts";
import { fallbackBox, plantShape, pottedShape, shapeOf } from "./shapes.ts";

export interface BlockModel {
  quads: Quad[];
  occludes: boolean;
  dims: boolean;
  fills: string[];
  group: string | null;
  cap: string | null;
  natural: boolean;
  raised: Quad[] | null;
}

export type PackModels = Map<string, Quad[]>;

const INVISIBLE = /^(air|void_air|cave_air|barrier|light|structure_void|moving_piston)$/;
const SEE_THROUGH = /(^|_)(leaves|glass|ice|slime|honey|grate|spawner|scaffolding|roots|bars|copper_grate)$|^(spawner|beacon)$/;
const SOLID_ICE = /^(packed|blue)_ice$/;
const JOINED = /(_leaves|glass|_pane|_bars|_fence|_wall|(^|_)ice|slime|honey|grate)$/;
const UNDER_WATER = /^(kelp|kelp_plant|seagrass|tall_seagrass|bubble_column)$/;
const NATURAL = /^(grass_block|dirt|coarse_dirt|podzol|sand|red_sand|stone|gravel|moss|netherrack|end_stone|deepslate|andesite|granite|diorite|tuff|water|.*_leaves|.*_log|short_grass)/;

const FULL_STRENGTH = 1;
const GLOWS: [RegExp, number][] = [
  [/^(flame|soul_flame|redstone_flame|copper_flame|fire|soul_fire|lava|lantern_light|soul_lantern_light|copper_lantern_light)$/, FULL_STRENGTH],
  [/^(glowstone|sea_lantern|shroomlight|end_rod|jack_o_lantern|nether_portal|end_portal)$|froglight|_on$/, 0.9],
  [/^(magma|cave_vines_lit)$/, 0.5],
  [/^(crying_obsidian|glow_lichen|amethyst_cluster|sculk|enchanting_table_top)/, 0.25],
];
const TRANSLUCENT = /(_stained_glass|tinted_glass|^water|^ice|frosted_ice|brittle_ice|^slime|^honey|nether_portal)$/;

export const glowOf = (texture: string): number => GLOWS.find(([rule]) => rule.test(texture))?.[1] ?? 0;

export const finished = (quads: Quad[]): Quad[] =>
  quads.map((quad) => ({ ...quad, glow: Math.max(quad.glow, glowOf(quad.texture)), translucent: TRANSLUCENT.test(quad.texture) }));

const isFullFace = (quad: Quad): boolean => {
  const axis = FACES[quad.side].normal.findIndex((part) => part !== 0);
  return [0, 1, 2].every((other) => other === axis || quad.corners.some((c) => c[other] < 0.001) && quad.corners.some((c) => c[other] > 0.999));
};

const isClosedCube = (quads: Quad[]): boolean =>
  FACES.every((_, side) => quads.some((quad) => quad.side === side && isFullFace(quad)));

const isSeeThrough = (name: string): boolean => SEE_THROUGH.test(name) && !SOLID_ICE.test(name);

const fluidLevel = (level = "0"): number => {
  const amount = Number(level);
  return amount >= 8 ? 16 : ((8 - amount) / 9) * 16;
};

const fluid = (texture: string, height: number): Quad[] => finished(box([0, 0, 0], [16, height, 16], texture));

const fluidIn = ({ name, props }: ParsedState): string | null => {
  if (name === "lava") return "lava";
  return name === "water" || props.waterlogged === "true" || UNDER_WATER.test(name) ? "water" : null;
};

function quadsOf(parsed: ParsedState, block: BlockState): Quad[] {
  const { name, props } = parsed;
  if (/^(water|lava|bubble_column)$/.test(name)) return [];
  if (parsed.name.startsWith("potted_") || name === "flower_pot") return pottedShape(props, name);
  const shape = shapeOf(parsed);
  if (shape) return shape;
  if (block.full || block.collides && /(_block|_leaves|glass|ice|_bricks|_planks|_ore)$/.test(name)) return cube(name);
  return block.collides ? fallbackBox(name) : plantShape(props, name);
}

const EMPTY: BlockModel = { quads: [], occludes: false, dims: false, fills: [], group: null, cap: null, natural: false, raised: null };

export function blockModel(block: BlockState, pack: PackModels = new Map()): BlockModel {
  const parsed = parseState(block.state);
  if (INVISIBLE.test(parsed.name)) return EMPTY;
  const own = pack.get(parsed.name);
  const name = plainName(parsed.name);
  const plain = { name, props: parsed.props };
  const solid = finished(own ?? (parsed.name.startsWith("potted_") ? pottedShape(parsed.props, name) : quadsOf(plain, block)));
  const liquid = fluidIn(plain);
  const surface = liquid ? fluid(liquid, name === "water" || name === "lava" ? fluidLevel(parsed.props.level) : 14) : [];
  const occludes = isClosedCube(solid) && !isSeeThrough(name);
  const group = JOINED.test(name) ? (name.endsWith("_leaves") ? "leaves" : name) : null;
  const top = solid.find((quad) => quad.normal[1] > 0.9) ?? solid[0];
  return {
    quads: [...solid, ...surface],
    occludes,
    dims: name.endsWith("_leaves") || liquid !== null,
    fills: [group, liquid].filter((entry): entry is string => entry !== null),
    group,
    cap: top && (block.collides || occludes) ? top.texture : liquid,
    natural: NATURAL.test(name),
    raised: liquid ? [...solid, ...fluid(liquid, 16)] : null,
  };
}
