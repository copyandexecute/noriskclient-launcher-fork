import type { ReactNode } from "react";
import { cn } from "../../../lib/utils";

interface ToggleButtonProps {
  active: boolean;
  label: string;
  disabled?: boolean;
  className?: string;
  onClick: () => void;
  children: ReactNode;
}

export function ToggleButton({ active, label, disabled, className, onClick, children }: ToggleButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex items-center justify-center rounded-md border transition-colors disabled:opacity-30",
        active
          ? "bg-white/15 border-white/40 text-white"
          : "bg-black/30 border-white/10 text-white/60 hover:text-white hover:border-white/25",
        className,
      )}
    >
      {children}
    </button>
  );
}
