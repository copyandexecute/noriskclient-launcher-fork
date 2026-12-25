export interface ParsedState {
  name: string;
  props: Record<string, string>;
}

export function parseState(state: string): ParsedState {
  const open = state.indexOf("[");
  if (open < 0) return { name: state.replace(/^minecraft:/, ""), props: {} };
  const pairs = state.slice(open + 1, state.lastIndexOf("]")).split(",");
  return {
    name: state.slice(0, open).replace(/^minecraft:/, ""),
    props: Object.fromEntries(pairs.map((pair) => pair.split("=")).filter((pair) => pair.length === 2)),
  };
}
