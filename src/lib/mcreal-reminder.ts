export const MCREAL_REMINDER_FLAG = "mcreal.launcher-reminder";

const MINUTE = 60_000;

export function minutesToPost(closesAt: unknown, lastReminded: number, now: number): number | null {
  if (typeof closesAt !== "number" || closesAt <= now || closesAt === lastReminded) return null;
  return Math.ceil((closesAt - now) / MINUTE);
}
