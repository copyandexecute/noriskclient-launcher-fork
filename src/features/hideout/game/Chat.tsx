import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../lib/utils";
import { glassSurface } from "../../../mobile/glass";
import { useThemeStore } from "../../../store/useThemeStore";
import type { Role } from "../protocol";
import { type LogEntry, useHideoutGame } from "./store";

const LONGEST_TEXT = 256;
const RECENT = 4;

const ROLE_COLORS: Record<Role, string> = {
  owner: "text-amber-300",
  builder: "text-emerald-300",
  guest: "text-sky-300",
};

function Line({ entry, className }: { entry: LogEntry; className?: string }) {
  return (
    <p className={cn("w-fit max-w-full break-words font-minecraft text-sm normal-case leading-snug text-white", className)}>
      {entry.name && entry.role && <span className={ROLE_COLORS[entry.role]}>{entry.name}: </span>}
      <span className={entry.name ? undefined : "text-white/75"}>{entry.text}</span>
    </p>
  );
}

export function RecentChat() {
  const log = useHideoutGame((state) => state.log);
  return (
    <div className="flex flex-col gap-1">
      {log.slice(-RECENT).map((entry) => (
        <Line key={entry.id} entry={entry} className="hideout-passing themed-radius bg-black/45 px-2.5 py-1" />
      ))}
    </div>
  );
}

interface ChatPanelProps {
  onSend(text: string): void;
  onClose(): void;
}

export function ChatPanel({ onSend, onClose }: ChatPanelProps) {
  const { t } = useTranslation();
  const accent = useThemeStore((state) => state.accentColor.value);
  const log = useHideoutGame((state) => state.log);
  const [text, setText] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
  }, []);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [log]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const message = text.trim();
    if (!message) return onClose();
    onSend(message);
    setText("");
    onClose();
  };

  return (
    <div style={glassSurface(accent, "solid")} className="themed-radius hideout-pop pointer-events-auto flex max-h-72 w-full max-w-xl flex-col sm:max-w-md">
      <div ref={list} className="custom-scrollbar flex min-h-0 flex-1 touch-pan-y flex-col gap-1.5 overflow-y-auto p-3">
        {log.map((entry) => (
          <Line key={entry.id} entry={entry} />
        ))}
      </div>
      <form onSubmit={submit} className="flex items-center gap-2 border-t border-white/10 p-2">
        <input
          ref={input}
          value={text}
          maxLength={LONGEST_TEXT}
          onChange={(event) => setText(event.target.value)}
          placeholder={t("hideout.game.chat.placeholder")}
          enterKeyHint="send"
          autoComplete="off"
          spellCheck={false}
          className="themed-radius min-w-0 flex-1 bg-black/35 px-3 py-2 font-minecraft text-base normal-case text-white outline-none placeholder:text-white/45"
        />
        <button type="submit" aria-label={t("hideout.game.chat.send")} className="p-2 text-white">
          <Icon icon="solar:plain-bold" className="h-5 w-5" />
        </button>
        <button type="button" onClick={onClose} aria-label={t("common.close")} className="p-2 text-white/70">
          <Icon icon="mdi:close" className="h-5 w-5" />
        </button>
      </form>
    </div>
  );
}
