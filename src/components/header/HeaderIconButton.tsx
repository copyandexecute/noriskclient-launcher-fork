import type { ReactNode } from "react";
import { Icon } from "@iconify/react";
import { cn } from "../../lib/utils";

interface HeaderIconButtonProps {
  icon: string;
  label: string;
  onClick: () => void;
  children?: ReactNode;
  className?: string;
}

export function HeaderIconButton({ icon, label, onClick, children, className }: HeaderIconButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "relative flex h-10 w-10 shrink-0 items-center justify-center text-white/60 outline-none transition-colors",
        "hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-white/60",
        className,
      )}
    >
      <Icon icon={icon} className="h-5 w-5" />
      {children}
    </button>
  );
}
