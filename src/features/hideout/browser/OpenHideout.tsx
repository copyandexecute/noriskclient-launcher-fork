import { type PointerEvent, useEffect, useRef, useState, type WheelEvent } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { PlayerAvatar } from "../../../components/friends/window/PlayerAvatar";
import { Button } from "../../../components/ui/buttons/Button";
import { RangeSlider } from "../../../components/ui/RangeSlider";
import { tapHaptic } from "../../../lib/haptics";
import { isMobile } from "../../../lib/platform";
import { cn } from "../../../lib/utils";
import { useBackHandler } from "../../../mobile/useBackHandler";
import type { HideoutWorld } from "../world";
import type { OpenedCard } from "./HideoutCard";
import { HouseStage } from "./house-stage";
import type { Studio } from "./studio";
import { skyOf, themeKey } from "./theme-look";
import { houseRect, type Rect } from "./view";

interface OpenHideoutProps {
  card: OpenedCard;
  studio: Studio;
  awake: boolean;
  calm: boolean;
  onClosed(): void;
  onEnter?(world: HideoutWorld): void;
}

type Phase = "loading" | "open" | "closing" | "entering";

const INSETS = isMobile ? { top: 84, bottom: 190 } : { top: 72, bottom: 108 };
const WHEEL_ZOOM = 0.0011;
const [KEY_TURN, KEY_TILT, KEY_ZOOM] = [0.9, 0.12, 1.15];

const KEYS: Record<string, (stage: HouseStage) => void> = {
  ArrowLeft: (stage) => stage.turnBy(-KEY_TURN, 0),
  ArrowRight: (stage) => stage.turnBy(KEY_TURN, 0),
  ArrowUp: (stage) => stage.turnBy(0, KEY_TILT),
  ArrowDown: (stage) => stage.turnBy(0, -KEY_TILT),
  "+": (stage) => stage.zoomBy(1 / KEY_ZOOM),
  "-": (stage) => stage.zoomBy(KEY_ZOOM),
};

function rectWithin(element: HTMLElement, host: HTMLElement): Rect {
  const [inner, outer] = [element.getBoundingClientRect(), host.getBoundingClientRect()];
  return { x: inner.x - outer.x, y: inner.y - outer.y, width: inner.width, height: inner.height };
}

export function OpenHideout({ card, studio, awake, calm, onClosed, onEnter }: OpenHideoutProps) {
  const { t } = useTranslation();
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const stage = useRef<HouseStage>();
  const [phase, setPhase] = useState<Phase>("loading");
  const [refused, setRefused] = useState(false);
  const [names, setNames] = useState<string[] | null>(null);
  const [cut, setCut] = useState<{ value: number; lowest: number; highest: number } | null>(null);
  const callbacks = useRef({ onClosed, onEnter });
  callbacks.current = { onClosed, onEnter };
  const { listing } = card;
  const theme = themeKey(listing.theme);

  useEffect(() => {
    const surface = host.current!;
    const opened = new HouseStage(
      {
        studio,
        host: surface,
        labels: labels.current!,
        listing,
        cardYaw: card.handle.yaw(),
        cardRect: () => houseRect(rectWithin(card.canvas, surface)),
        insets: INSETS,
        calm,
      },
      {
        onReady: (range) => {
          setCut(range);
          setPhase("open");
        },
        onVisitors: setNames,
        onRefused: () => setRefused(true),
        onClosed: () => callbacks.current.onClosed(),
        onArrived: (world) => callbacks.current.onEnter?.(world),
      },
    );
    stage.current = opened;
    return () => {
      opened.dispose();
      card.handle.redraw();
    };
  }, [studio, card]);

  useEffect(() => stage.current?.setAwake(awake), [awake]);

  const close = () => {
    if (phase === "entering") return;
    setPhase("closing");
    stage.current?.close();
  };
  const enter = () => {
    tapHaptic();
    setPhase("entering");
    void stage.current?.enter();
  };
  useBackHandler(true, close);

  const latestClose = useRef(close);
  latestClose.current = close;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") latestClose.current();
      if (event.target instanceof HTMLInputElement || !stage.current) return;
      KEYS[event.key]?.(stage.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    stage.current?.press(event.pointerId, event.clientX, event.clientY, event.timeStamp);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) =>
    stage.current?.drag(event.pointerId, event.clientX, event.clientY, event.timeStamp);
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => stage.current?.release(event.pointerId);
  const onWheel = (event: WheelEvent<HTMLDivElement>) => stage.current?.zoomBy(Math.exp(event.deltaY * WHEEL_ZOOM));

  const covering = phase === "open" || phase === "entering";
  const controls = cn("transition-[opacity,transform] duration-300 ease-out", phase !== "open" && "pointer-events-none opacity-0");

  return (
    <div role="dialog" aria-label={listing.name} className="absolute inset-0 z-20 overflow-hidden">
      <div
        className={cn("absolute inset-0 transition-opacity ease-out", covering ? "opacity-100 duration-500" : "opacity-0 duration-700")}
        style={{ background: skyOf(listing.theme) }}
      />
      <div
        ref={host}
        className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      />
      <div ref={labels} className="pointer-events-none absolute inset-0 overflow-hidden" />

      <header className={cn("absolute inset-x-0 top-0 flex items-center gap-3 px-4 pt-[calc(env(safe-area-inset-top)+1rem)]", controls, phase !== "open" && "-translate-y-3")}>
        <span className="themed-head block shrink-0 overflow-hidden">
          <PlayerAvatar uuid={listing.id} name={listing.name} size={44} />
        </span>
        <div className="min-w-0 flex-1 [text-shadow:0_2px_4px_rgba(0,0,0,0.5)]">
          <h2 className="truncate font-minecraft text-2xl normal-case leading-tight text-white">{listing.name}</h2>
          <p className="truncate font-minecraft text-sm normal-case leading-tight text-white/75">
            {[theme && t(theme), names?.filter((name) => name !== listing.name).join(", ")].filter(Boolean).join(" · ")}
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label={t("hideout.browser.close")}
          className="themed-radius flex h-11 w-11 shrink-0 items-center justify-center bg-black/45 text-white transition-colors hover:bg-black/70"
        >
          <Icon icon="mdi:close" className="h-6 w-6" />
        </button>
      </header>

      <footer
        className={cn(
          "absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]",
          controls,
          phase !== "open" && "translate-y-4",
        )}
      >
        {refused && <p className="font-minecraft text-base normal-case text-amber-300">{t("hideout.browser.closed")}</p>}
        <div className={cn("themed-radius flex w-full max-w-xl gap-4 bg-black/55 p-3 px-4", isMobile ? "flex-col" : "items-center")}>
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Icon icon="solar:layers-bold" className="h-5 w-5 shrink-0 text-white/80" />
            <span className="shrink-0 font-minecraft text-sm normal-case text-white/80">{t("hideout.browser.cut")}</span>
            {cut && (
              <RangeSlider
                value={cut.value}
                min={cut.lowest}
                max={cut.highest}
                step={0.25}
                size="sm"
                showValue={false}
                className="-my-2 translate-y-1"
                onChange={(value) => stage.current?.setCut(value)}
              />
            )}
          </div>
          {onEnter && (
            <Button
              variant="default"
              size="md"
              disabled={refused}
              onClick={enter}
              widthClassName={isMobile ? "w-full" : undefined}
              icon={<Icon icon="solar:login-3-bold" className="h-5 w-5" />}
            >
              {t("hideout.browser.enter")}
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
