import type { ServerModChoice } from "../types/profile";

export function takeAlong(mods: ServerModChoice[], taken: ReadonlySet<string>, fileName: string): Set<string> {
  const next = new Set(taken);
  const waiting = [fileName];
  while (waiting.length > 0) {
    const current = waiting.pop()!;
    if (next.has(current)) continue;
    next.add(current);
    waiting.push(...(mods.find((mod) => mod.file_name === current)?.needs ?? []));
  }
  return next;
}

export function leaveOut(taken: ReadonlySet<string>, fileName: string): Set<string> {
  const next = new Set(taken);
  next.delete(fileName);
  return next;
}
