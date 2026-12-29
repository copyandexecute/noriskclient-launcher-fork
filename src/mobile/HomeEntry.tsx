import { useState, type ReactNode } from "react";
import { Icon } from "@iconify/react";
import { cn } from "../lib/utils";
import { useThemeStore } from "../store/useThemeStore";
import { glassSurface } from "./glass";
import { MobileSheet } from "./MobileSheet";

interface HomeEntryProps {
  title: string;
  icon: string;
  active?: boolean;
  children: ReactNode;
}

export function HomeEntry({ title, icon, active = false, children }: HomeEntryProps) {
  const accent = useThemeStore((s) => s.accentColor.value);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="themed-radius flex items-center gap-2 px-4 py-2 font-minecraft text-base normal-case text-white backdrop-blur-xl active:brightness-125"
        style={glassSurface(accent)}
      >
        <Icon icon={icon} className={cn("h-5 w-5", active && "text-green-400")} />
        {title}
      </button>
      {open && (
        <MobileSheet title={title} onClose={() => setOpen(false)}>
          <div className="pb-3 pt-1">{children}</div>
        </MobileSheet>
      )}
    </>
  );
}
