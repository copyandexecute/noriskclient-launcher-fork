import { useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { glassSurface } from "../../../mobile/glass";
import { useThemeStore } from "../../../store/useThemeStore";
import { useHideoutGame } from "./store";

interface GameMenuProps {
  onHome(): void;
  onVisit(name: string): void;
  onLeave(): void;
}

type Page = "main" | "visit" | "people";

const NAME = /^\w{2,16}$/;

function Entry({ icon, onClick, children }: { icon: string; onClick(): void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="themed-radius flex w-full items-center gap-3 px-3 py-2.5 text-left font-minecraft text-base normal-case text-white hover:bg-white/10 focus-visible:bg-white/10 active:bg-white/20"
    >
      <Icon icon={icon} className="h-5 w-5 shrink-0" />
      {children}
    </button>
  );
}

function VisitForm({ onVisit }: { onVisit(name: string): void }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (NAME.test(name.trim())) onVisit(name.trim());
  };
  return (
    <form onSubmit={submit} className="flex items-center gap-2 p-2">
      <input
        autoFocus
        value={name}
        maxLength={16}
        onChange={(event) => setName(event.target.value)}
        placeholder={t("hideout.game.menu.visit_name")}
        enterKeyHint="go"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        className="themed-radius min-w-0 flex-1 bg-black/35 px-3 py-2 font-minecraft text-base normal-case text-white outline-none placeholder:text-white/45"
      />
      <button type="submit" aria-label={t("hideout.game.menu.visit")} className="p-2 text-white">
        <Icon icon="solar:arrow-right-linear" className="h-5 w-5" />
      </button>
    </form>
  );
}

function PeopleList() {
  const { t } = useTranslation();
  const people = useHideoutGame((state) => state.people);
  return (
    <ul className="custom-scrollbar max-h-72 touch-pan-y overflow-y-auto p-1">
      {people.map(({ entity, name, role }) => (
        <li key={entity} className="flex items-baseline justify-between gap-4 px-3 py-1.5 font-minecraft text-base normal-case text-white">
          <span className="truncate">{name}</span>
          <span className="shrink-0 text-sm text-white/60">{t(`hideout.game.role.${role}`)}</span>
        </li>
      ))}
    </ul>
  );
}

export function GameMenu({ onHome, onVisit, onLeave }: GameMenuProps) {
  const { t } = useTranslation();
  const accent = useThemeStore((state) => state.accentColor.value);
  const [page, setPage] = useState<Page>("main");
  const back = <Entry icon="solar:arrow-left-linear" onClick={() => setPage("main")}>{t("common.back")}</Entry>;

  return (
    <div style={glassSurface(accent, "solid")} className="themed-radius hideout-pop pointer-events-auto w-64 p-1.5">
      {page === "main" && (
        <>
          <Entry icon="solar:home-2-bold" onClick={onHome}>{t("hideout.game.menu.home")}</Entry>
          <Entry icon="solar:global-bold" onClick={() => setPage("visit")}>{t("hideout.game.menu.visit")}</Entry>
          <Entry icon="solar:users-group-rounded-bold" onClick={() => setPage("people")}>{t("hideout.game.menu.people")}</Entry>
          <Entry icon="solar:logout-3-bold" onClick={onLeave}>{t("hideout.game.menu.leave")}</Entry>
        </>
      )}
      {page === "visit" && <>{back}<VisitForm onVisit={onVisit} /></>}
      {page === "people" && <>{back}<PeopleList /></>}
    </div>
  );
}
