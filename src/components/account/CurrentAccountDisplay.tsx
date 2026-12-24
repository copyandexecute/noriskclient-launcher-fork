import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import { useEntranceAnimation } from "../../hooks/useEntranceAnimation";
import { cn } from "../../lib/utils";
import { useMinecraftAuthStore } from "../../store/minecraft-auth-store";
import { PlayerHead } from "../common/PlayerHead";

interface CurrentAccountDisplayProps {
  onClick?: () => void;
  className?: string;
}

export function CurrentAccountDisplay({ onClick, className }: CurrentAccountDisplayProps) {
  const { t } = useTranslation();
  const activeAccount = useMinecraftAuthStore((state) => state.activeAccount);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEntranceAnimation(
    buttonRef,
    { scale: 0.95, opacity: 0 },
    { scale: 1, opacity: 1, duration: 0.4, ease: "power2.out" },
  );

  const username = activeAccount
    ? activeAccount.minecraft_username || activeAccount.username || t("auth.unknown")
    : t("auth.addAccount");

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      title={username}
      className={cn(
        "flex min-w-0 max-w-full items-center gap-2.5 border border-white/10 bg-white/[0.06] px-3 text-white outline-none transition-colors",
        "hover:border-white/20 hover:bg-white/[0.12] focus-visible:ring-2 focus-visible:ring-white/60",
        className,
      )}
    >
      <span className="flex h-6 w-6 shrink-0 items-center justify-center">
        {activeAccount ? (
          <PlayerHead uuid={activeAccount.id} username={username} size={64} fill className="text-xs" />
        ) : (
          <Icon icon="solar:user-plus-bold" className="h-5 w-5" />
        )}
      </span>
      <span className="truncate font-smallcaps text-base leading-none">{username}</span>
      <Icon icon="solar:alt-arrow-down-bold" className="h-4 w-4 shrink-0 text-white/60" />
    </button>
  );
}
