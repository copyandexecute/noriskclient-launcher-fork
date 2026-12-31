import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { WebGLBoundary } from "../../../components/WebGLBoundary";
import { tapHaptic } from "../../../lib/haptics";
import { isMobile } from "../../../lib/platform";
import { cn } from "../../../lib/utils";
import { useBackHandler } from "../../../mobile/useBackHandler";
import { ChatPanel, RecentChat } from "./Chat";
import "./game.css";
import { GameMenu } from "./GameMenu";
import { HideoutSession } from "./session";
import { SignText } from "./SignText";
import { Status } from "./Status";
import { useHideoutGame } from "./store";
import { ThumbStick } from "./ThumbStick";

export interface HideoutGameProps {
  hideout: string | null;
  onLeave(): void;
  onReady?(): void;
}

type Panel = "chat" | "menu" | null;

const hasTouch = isMobile || window.matchMedia("(pointer: coarse)").matches;
const HINT_MS = 3500;
const TILE = "themed-radius pointer-events-auto flex shrink-0 items-center justify-center bg-black/45 text-white transition-colors hover:bg-black/70 active:bg-black/70";
const NOTE = "themed-radius bg-black/55 px-3 py-1.5 font-minecraft text-sm normal-case text-white";

const PROMPT_ICONS = {
  seat: "solar:arrow-down-bold",
  stand: "solar:arrow-up-bold",
  radio: "solar:music-notes-bold",
  door: "solar:login-3-bold",
  switch: "solar:bolt-bold",
  sign: "solar:book-bold",
} as const;

function Hint() {
  const hint = useHideoutGame((state) => state.hint);
  const [seen, setSeen] = useState<number | null>(null);
  useEffect(() => {
    if (!hint) return;
    const timer = window.setTimeout(() => setSeen(hint.id), HINT_MS);
    return () => window.clearTimeout(timer);
  }, [hint]);
  if (!hint || hint.id === seen) return null;
  return (
    <p key={hint.id} className={cn(NOTE, "hideout-pop text-center")}>
      {hint.text}
    </p>
  );
}

function Prompt() {
  const { t } = useTranslation();
  const prompt = useHideoutGame((state) => state.prompt);
  const reading = useHideoutGame((state) => state.reading !== null);
  if (!prompt || reading || hasTouch) return null;
  return (
    <span className={cn(NOTE, "flex items-center gap-2 whitespace-nowrap py-1 pl-1.5")}>
      <kbd className="themed-radius bg-white px-1.5 font-minecraft text-sm text-black">E</kbd>
      {t(`hideout.game.use.${prompt}`)}
    </span>
  );
}

function ActionButton({ onUse }: { onUse(): void }) {
  const { t } = useTranslation();
  const prompt = useHideoutGame((state) => (state.reading ? "sign" : state.prompt));
  if (!prompt) return null;
  return (
    <button
      type="button"
      onPointerDown={onUse}
      className={cn(TILE, "hideout-pop h-20 min-w-20 flex-col gap-1 bg-black/60 px-3 font-minecraft text-sm normal-case")}
    >
      <Icon icon={PROMPT_ICONS[prompt]} className="h-7 w-7" />
      {t(`hideout.game.use.${prompt}`)}
    </button>
  );
}

function BaseTitle() {
  const base = useHideoutGame((state) => state.base);
  const people = useHideoutGame((state) => state.people.length);
  if (!base) return null;
  return (
    <div className="themed-radius flex h-11 w-fit min-w-0 max-w-full items-center gap-3 bg-black/45 px-4 font-minecraft text-lg normal-case text-white">
      <span className="truncate">{base}</span>
      <span className="flex shrink-0 items-center gap-1 text-sm text-white/75">
        <Icon icon="solar:user-bold" className="h-4 w-4" />
        {people}
      </span>
    </div>
  );
}

function Arrival({ fades }: { fades: boolean }) {
  const { t } = useTranslation();
  const arrivals = useHideoutGame((state) => state.arrivals);
  if (arrivals === 0) return null;
  return (
    <>
      {(fades || arrivals > 1) && <div key={arrivals} className="hideout-arrive pointer-events-none absolute inset-0 z-20" />}
      <p className="hideout-passing pointer-events-none absolute inset-x-6 bottom-[24%] z-10 text-center">
        <span className={cn(NOTE, "inline-block")}>{t(hasTouch ? "hideout.game.help.touch" : "hideout.game.help.keys")}</span>
      </p>
    </>
  );
}

function Game({ hideout, onLeave, onReady }: HideoutGameProps) {
  const { t, i18n } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const prompt = useRef<HTMLDivElement>(null);
  const session = useRef<HideoutSession>();
  const [panel, setPanel] = useState<Panel>(null);
  const controls = useCallback(() => session.current?.controls, []);
  const toggle = (wanted: Panel) => setPanel((open) => (open === wanted ? null : wanted));

  const back = () => {
    if (useHideoutGame.getState().reading) useHideoutGame.setState({ reading: null });
    else if (panel) setPanel(null);
    else onLeave();
  };
  const actions = useRef({ back, onReady });
  actions.current = { back, onReady };
  useBackHandler(true, back);

  useEffect(() => {
    if (!canvas.current || !overlay.current || !prompt.current) return;
    const view = { canvas: canvas.current, overlay: overlay.current, prompt: prompt.current, language: i18n.language };
    session.current = new HideoutSession(view, hideout, {
      back: () => actions.current.back(),
      chat: () => setPanel("chat"),
      menu: () => toggle("menu"),
      ready: () => actions.current.onReady?.(),
    });
    return () => session.current?.dispose();
  }, [hideout]);

  useEffect(() => {
    if (!panel) return;
    session.current?.controls.release();
    useHideoutGame.setState({ reading: null });
  }, [panel]);

  const sendChat = (text: string) => session.current?.send({ type: "chat", text });
  const goHome = () => {
    setPanel(null);
    session.current?.visit(null);
  };
  const visit = (name: string) => {
    setPanel(null);
    sendChat(`/visit ${name}`);
  };
  const use = () => {
    tapHaptic();
    session.current?.use();
  };

  return (
    <div className="hideout-game absolute inset-0 overflow-hidden bg-[#0a0b12]">
      <canvas ref={canvas} />
      <ThumbStick controls={controls} />
      <div ref={overlay} className="pointer-events-none absolute inset-0 overflow-hidden" />
      <div ref={prompt} className="hideout-prompt pointer-events-none">
        <Prompt />
      </div>
      <Arrival fades={!onReady} />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 px-4 pt-[calc(env(safe-area-inset-top)+1rem)]">
        <div className="flex min-w-0 flex-col gap-2">
          <BaseTitle />
          {panel !== "chat" && <RecentChat />}
        </div>
        <div className="relative flex shrink-0 gap-2">
          <button type="button" onClick={() => session.current?.turn(1)} aria-label={t("hideout.game.turn")} className={cn(TILE, "h-11 w-11")}>
            <Icon icon="solar:refresh-bold" className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => toggle("chat")} aria-label={t("hideout.game.chat.open")} className={cn(TILE, "h-11 w-11")}>
            <Icon icon="solar:chat-round-dots-bold" className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => toggle("menu")} aria-label={t("hideout.game.menu.title")} className={cn(TILE, "h-11 w-11")}>
            <Icon icon="solar:menu-dots-bold" className="h-5 w-5" />
          </button>
          {panel === "menu" && (
            <div className="absolute right-0 top-14">
              <GameMenu onHome={goHome} onVisit={visit} onLeave={onLeave} />
            </div>
          )}
        </div>
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 z-10 flex flex-col items-center gap-3 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]"
        style={{ bottom: "var(--keyboard-inset, 0px)", transition: "bottom var(--keyboard-duration, 250ms) var(--keyboard-ease, ease-out)" }}
      >
        <Hint />
        {hasTouch && panel !== "chat" && (
          <div className="mb-8 mr-1 flex h-20 self-end">
            <ActionButton onUse={use} />
          </div>
        )}
        <SignText />
        {panel === "chat" && <ChatPanel onSend={sendChat} onClose={() => setPanel(null)} />}
      </div>

      <Status onRetry={() => session.current?.tryAgain()} onLeave={onLeave} />
    </div>
  );
}

export function HideoutGame(props: HideoutGameProps) {
  const { t } = useTranslation();
  return (
    <WebGLBoundary
      label="hideout game"
      fallback={<p className="flex h-full items-center justify-center p-6 text-center font-minecraft text-white/70">{t("webgl.unavailable")}</p>}
    >
      <Game {...props} />
    </WebGLBoundary>
  );
}
