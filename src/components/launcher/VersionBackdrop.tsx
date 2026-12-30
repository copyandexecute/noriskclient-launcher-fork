const WIDEST_FONT_VW = 17;
const TEXT_WIDTH_VW = 84;
const MAX_FONT_VH = 34;

export function VersionBackdrop({ version }: { version: string }) {
  const fontVw = Math.min(WIDEST_FONT_VW, TEXT_WIDTH_VW / Math.max(1, version.length));
  return (
    <div
      aria-hidden
      key={version}
      className="pointer-events-none absolute inset-x-0 top-[4%] select-none overflow-hidden whitespace-nowrap text-center font-minecraft leading-none tracking-tighter text-[rgba(var(--accent-rgb),0.4)] duration-300 motion-safe:animate-in motion-safe:fade-in"
      style={{ fontSize: `min(${fontVw}vw, ${MAX_FONT_VH}vh)` }}
    >
      {version}
    </div>
  );
}
