import type { ReactNode } from "react";
import { Icon } from "@iconify/react";
import { readableInk } from "../../lib/color";
import { useThemeStore } from "../../store/useThemeStore";

const STOP_COLOR = "#dc2626";

interface LaunchDeckShellProps {
  media: ReactNode;
  children: ReactNode;
  actions: ReactNode;
  launching: boolean;
}

export function LaunchDeckShell({ media, children, actions, launching }: LaunchDeckShellProps) {
  return (
    <div className="radius-outer relative flex h-[88px] items-center gap-4 overflow-hidden rounded-lg border border-white/10 bg-[#0d0d10] p-3 [--radius-gap:6px]">
      {launching && (
        <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 overflow-hidden">
          <span className="block h-full w-1/3 animate-indeterminate bg-[var(--accent)] motion-reduce:animate-none" />
        </span>
      )}
      <div className="radius-inner h-16 w-16 shrink-0">{media}</div>
      <div className="min-w-0 flex-1">{children}</div>
      <div className="radius-inner flex h-full shrink-0 items-stretch gap-2">{actions}</div>
    </div>
  );
}

interface DeckLaunchButtonProps {
  label: string;
  stopLabel: string;
  launching: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export function DeckLaunchButton({ label, stopLabel, launching, disabled = false, onClick }: DeckLaunchButtonProps) {
  const accent = useThemeStore((state) => state.accentColor.value);
  const color = launching ? STOP_COLOR : accent;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-full min-w-44 items-center justify-center gap-3 px-7 font-smallcaps text-3xl leading-none outline-none transition-[filter,transform] duration-200 hover:brightness-110 focus-visible:ring-2 focus-visible:ring-white/70 active:translate-y-px active:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
      style={{
        backgroundColor: color,
        color: readableInk(color),
        boxShadow: "inset 0 -4px 0 rgba(0,0,0,0.24)",
      }}
    >
      <Icon icon={launching ? "solar:stop-bold" : "solar:play-bold"} className="h-6 w-6 shrink-0" />
      <span className="-translate-y-0.5">{launching ? stopLabel : label}</span>
    </button>
  );
}
