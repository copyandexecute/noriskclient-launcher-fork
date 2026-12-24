import { memo, useEffect, useRef, useState } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { PlayerAvatar } from "../../../components/friends/window/PlayerAvatar";
import "../../../components/friends/window/friends-window.css";
import { cn } from "../../../lib/utils";
import type { HideoutListing } from "../protocol";
import { type CardHandle, sharpness, type Studio } from "./studio";
import { skyOf, themeKey } from "./theme-look";

export interface OpenedCard {
  listing: HideoutListing;
  canvas: HTMLCanvasElement;
  handle: CardHandle;
}

interface HideoutCardProps {
  listing: HideoutListing;
  studio: Studio;
  lifted: boolean;
  onOpen(card: OpenedCard): void;
}

const NEARBY = "160px";

export const HideoutCard = memo(function HideoutCard({ listing, studio, lifted, onOpen }: HideoutCardProps) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<CardHandle>();
  const [shown, setShown] = useState(false);
  const theme = themeKey(listing.theme);

  useEffect(() => {
    const surface = canvas.current!;
    const card = studio.addCard(surface, listing, () => setShown(true));
    handle.current = card;
    const sizes = new ResizeObserver(([{ contentRect }]) => {
      surface.width = Math.round(contentRect.width * sharpness());
      surface.height = Math.round(contentRect.height * sharpness());
      card.redraw();
    });
    const sight = new IntersectionObserver(([{ isIntersecting }]) => card.setVisible(isIntersecting), { rootMargin: NEARBY });
    sizes.observe(surface);
    sight.observe(surface);
    return () => {
      sizes.disconnect();
      sight.disconnect();
      card.remove();
    };
  }, [studio]);

  useEffect(() => handle.current?.update(listing), [listing]);

  return (
    <button
      type="button"
      aria-label={t("hideout.browser.open", { name: listing.name })}
      onClick={() => onOpen({ listing, canvas: canvas.current!, handle: handle.current! })}
      onPointerEnter={() => handle.current?.setHovered(true)}
      onPointerLeave={() => handle.current?.setHovered(false)}
      className="themed-radius group relative block aspect-[5/4] w-full overflow-hidden border border-white/10 p-0 text-left outline-none transition-[border-color,box-shadow,transform] duration-300 ease-out hover:border-[var(--accent)] hover:shadow-[0_10px_34px_-12px_var(--accent)] focus-visible:border-[var(--accent)] motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-[0.985]"
      style={{ background: skyOf(listing.theme) }}
    >
      {!shown && <span className="absolute inset-0 m-auto h-16 w-32 rounded-[50%] bg-white/10 blur-md motion-safe:animate-pulse" />}
      <canvas
        ref={canvas}
        className={cn("absolute inset-0 h-full w-full transition-opacity duration-500", shown ? "opacity-100" : "opacity-0", lifted && "invisible")}
      />
      <span className="absolute inset-x-0 bottom-0 flex items-center gap-2.5 bg-gradient-to-t from-black/75 via-black/45 to-transparent px-3 pb-2.5 pt-7">
        <span className="themed-head block shrink-0 overflow-hidden">
          <PlayerAvatar uuid={listing.id} name={listing.name} size={32} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-minecraft text-lg normal-case leading-tight text-white">{listing.name}</span>
          {theme && <span className="block truncate font-minecraft text-xs normal-case leading-tight text-white/65">{t(theme)}</span>}
        </span>
        <PlayerCount players={listing.players} />
      </span>
    </button>
  );
});

export function PlayerCount({ players }: { players: number }) {
  const { t } = useTranslation();
  return (
    <span
      aria-label={t("hideout.browser.players", { number: players })}
      className="flex shrink-0 items-center gap-1 font-minecraft text-base normal-case leading-none text-white"
    >
      <Icon icon="solar:user-rounded-bold" className="h-4 w-4 text-[var(--accent)]" />
      {players}
    </span>
  );
}
