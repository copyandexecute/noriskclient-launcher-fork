import type { ButtonHTMLAttributes } from "react";
import { Icon } from "@iconify/react";
import { cn } from "../../../lib/utils";

interface NavButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: string;
  label?: string;
  isActive?: boolean;
  activeInk: string;
}

export function NavButton({ icon, label, isActive = false, activeInk, className, ...props }: NavButtonProps) {
  return (
    <button
      type="button"
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "group flex h-full w-full flex-col items-center justify-center gap-1 outline-none",
        "transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-white/60",
        !isActive && "text-white/55 hover:bg-white/[0.06] hover:text-white",
        className,
      )}
      style={isActive ? { color: activeInk } : undefined}
      {...props}
    >
      <Icon
        icon={icon}
        className="h-7 w-7 transition-transform duration-200 motion-safe:group-hover:scale-110 motion-safe:group-active:scale-95"
      />
      {label && <span className="whitespace-nowrap font-smallcaps text-xs leading-none">{label}</span>}
    </button>
  );
}
