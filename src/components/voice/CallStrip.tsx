import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { useVoiceStore } from "../../store/voice-store";
import { callMode, chatCallTiles } from "../../lib/voice-call";
import { sameUuid } from "../../lib/uuid";
import { isMobile } from "../../lib/platform";
import { PlayerAvatar } from "../friends/window/PlayerAvatar";
import { AnswerButtons, HangUpButton, InviteButton, MuteButtons } from "./CallControls";
import { LiveBadge } from "./LiveBadge";
import { ShareButton } from "./ShareButton";
import { useCallPeers, useCallTimer, useChatCallState, useIsSpeaking, usePlayerName } from "./hooks";
import { usePeerMenu, usePeerVoice } from "./PeerMenu";
import "./voice-call.css";

const STRIP_TILES = 5;

function StripTile({ uuid, ringing, speaking, self }: { uuid: string; ringing: boolean; speaking: boolean; self: boolean }) {
  const { muted } = usePeerVoice(uuid);
  const { ref, onContextMenu, menu } = usePeerMenu<HTMLSpanElement>(uuid, !self);
  return (
    <span ref={ref} className="vc-tile" data-small data-speaking={speaking && !ringing} onContextMenu={onContextMenu}>
      <PlayerAvatar uuid={uuid} name={usePlayerName(uuid)} size={24} dim={ringing || (!self && muted)} />
      <LiveBadge sharer={uuid} />
      {menu}
    </span>
  );
}

export function CallStrip({ partner }: { partner: string }) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const { call, shown, ringing } = useChatCallState(partner);
  const view = useVoiceStore((s) => s.view);
  const peers = useCallPeers(partner);
  const isSpeaking = useIsSpeaking();
  const timer = useCallTimer(shown && call && !ringing ? call.startedAt : null);
  const visible = shown && !!view.me;
  const mode = callMode(call, view.rings);
  const tiles = view.me ? chatCallTiles(call, view.me, peers) : [];

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div
          key="call-strip"
          className="vc-strip fw-line-b"
          data-phone={isMobile}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
          animate={reduceMotion ? { opacity: 1 } : { opacity: 1, height: isMobile ? 52 : 44 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
        >
          <Icon icon="solar:phone-calling-bold" className="h-4 w-4 shrink-0 text-[var(--fw-success)]" />
          <span className="flex gap-1">
            {tiles
              .slice(0, STRIP_TILES)
              .map((tile) => (
                <StripTile key={tile.uuid} uuid={tile.uuid} ringing={tile.ringing} speaking={isSpeaking(tile.uuid)} self={sameUuid(tile.uuid, view.me)} />
              ))}
            {tiles.length > STRIP_TILES && <span className="fw-label fw-num self-center">+{tiles.length - STRIP_TILES}</span>}
          </span>
          <span className="vc-strip-state fw-label fw-num">
            <span>{ringing ? t("voice.calling") : timer}</span>
          </span>
          {mode === "joined" && isMobile ? (
            call && <InviteButton call={call} />
          ) : mode === "joined" ? (
            <>
              <MuteButtons withDevices={false} />
              {call && <ShareButton call={call} />}
              <HangUpButton wide={false} />
            </>
          ) : (
            call && <AnswerButtons group={call.group} incoming={mode === "incoming"} wide={false} />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
