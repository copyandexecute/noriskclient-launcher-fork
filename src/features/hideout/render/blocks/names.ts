import { MATERIALS } from "../textures/palette.ts";
import { dyeOf, woodOf } from "../textures/recipes.ts";

const PART = /_(stairs|slab|wall|fence|fence_gate|button|pressure_plate|sign|wall_sign|hanging_sign|wall_hanging_sign)$/;
const PLURAL = /(brick|tile)$/;

export const plainName = (name: string): string => name.replace(/^(waxed|infested|potted)_/, "");

export function materialTexture(name: string): string {
  const base = name.replace(PART, "");
  if (base === "bamboo_mosaic") return base;
  if (base === "petrified_oak") return "oak_planks";
  if (woodOf(base) === base) return `${base}_planks`;
  if (PLURAL.test(base)) return `${base}s`;
  if (base === "light_weighted") return "gold_block";
  if (base === "heavy_weighted") return "iron_block";
  if (base === "quartz" || base === "purpur") return `${base}_block`;
  return base;
}

export function bedColor(name: string): string {
  const dye = dyeOf(name);
  return dye ? `${dye}_wool` : "hay_block_side";
}

export const isWood = (name: string): boolean => woodOf(name) !== undefined;

export const isKnownMaterial = (name: string): boolean => name in MATERIALS;
