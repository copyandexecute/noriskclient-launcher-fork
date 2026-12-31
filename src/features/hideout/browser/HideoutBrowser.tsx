import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/buttons/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { LoadingState } from "../../../components/ui/LoadingState";
import { SearchWithFilters } from "../../../components/ui/SearchWithFilters";
import { WebGLBoundary } from "../../../components/WebGLBoundary";
import { useWindowFocus } from "../../../hooks/useWindowFocus";
import { isMobile } from "../../../lib/platform";
import { cn } from "../../../lib/utils";
import type { HideoutListing } from "../protocol";
import type { HideoutWorld } from "../world";
import { HideoutCard, type OpenedCard } from "./HideoutCard";
import { shownHideouts, type SortOrder } from "./listing";
import { OpenHideout } from "./OpenHideout";
import { Studio } from "./studio";
import { useHideoutList } from "./useHideoutList";

export interface HideoutBrowserProps {
  onBack?(): void;
  onEnter?(listing: HideoutListing, world: HideoutWorld): void;
}

const canUnpack = "DecompressionStream" in window;

function Header({ onBack }: { onBack(): void }) {
  const { t } = useTranslation();
  return (
    <header className="mb-3 flex shrink-0 items-center gap-2">
      <button type="button" onClick={onBack} aria-label={t("common.back")} className="-ml-2 flex h-11 w-11 items-center justify-center bg-transparent text-white active:opacity-60">
        <Icon icon="solar:alt-arrow-left-linear" className="h-7 w-7" />
      </button>
      <h1 className="font-minecraft text-2xl normal-case text-white">{t("nav.hideouts")}</h1>
    </header>
  );
}

function Page({ onBack, children }: { onBack?(): void; children: ReactNode }) {
  return (
    <div className={cn("flex h-full flex-col p-4", onBack && "pt-[calc(env(safe-area-inset-top)+0.75rem)]")}>
      {onBack && <Header onBack={onBack} />}
      {children}
    </div>
  );
}

function Unreachable({ onRetry }: { onRetry(): void }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon="solar:cloud-cross-bold"
      message={t("hideout.browser.unreachable.title")}
      description={t("hideout.browser.unreachable.hint")}
      smallDescription
      action={<Button size="sm" onClick={onRetry}>{t("hideout.browser.retry")}</Button>}
    />
  );
}

function useStudio(onBroken: () => void): Studio | null {
  const [studio, setStudio] = useState<Studio | null>(null);
  useEffect(() => {
    const opened = new Studio(onBroken);
    setStudio(opened);
    return () => opened.dispose();
  }, []);
  return studio;
}

function Hideouts({ onBack, onEnter, onBroken }: HideoutBrowserProps & { onBroken(): void }) {
  const { t } = useTranslation();
  const studio = useStudio(onBroken);
  const calm = useReducedMotion() ?? false;
  const awake = useWindowFocus();
  const list = useRef<HTMLDivElement>(null);
  const { status, hideouts, retry } = useHideoutList(awake);
  const [search, setSearch] = useState("");
  const [order, setOrder] = useState<SortOrder>("players");
  const [opened, setOpened] = useState<OpenedCard | null>(null);
  const shown = useMemo(() => shownHideouts(hideouts, search, order), [hideouts, search, order]);
  const sortOptions = useMemo(
    () => [
      { value: "players", label: t("hideout.browser.sort.players"), icon: "solar:users-group-rounded-bold" },
      { value: "newest", label: t("hideout.browser.sort.newest"), icon: "solar:sort-by-time-bold" },
      { value: "name", label: t("hideout.browser.sort.name"), icon: "solar:text-bold" },
    ],
    [t],
  );

  useEffect(() => {
    if (list.current) list.current.inert = opened !== null;
  }, [opened]);
  useEffect(() => studio?.setTurning(awake && !calm), [studio, awake, calm]);

  return (
    <div className="relative h-full overflow-hidden">
      <div ref={list} className="h-full">
        <Page onBack={onBack}>
          <SearchWithFilters
            className="mb-4 shrink-0"
            placeholder={t("hideout.browser.search")}
            searchValue={search}
            onSearchChange={setSearch}
            sortOptions={sortOptions}
            sortValue={order}
            onSortChange={(value) => setOrder(value as SortOrder)}
            dropdownSize="sm"
            compact={isMobile}
          />
          <div className="no-scrollbar -mx-1 min-h-0 flex-1 overflow-y-auto px-1 pt-1">
            {status === "loading" && <LoadingState message={t("hideout.browser.loading")} />}
            {status === "unreachable" && <Unreachable onRetry={retry} />}
            {status === "ready" && hideouts.length === 0 && (
              <EmptyState icon="solar:home-2-bold" message={t("hideout.browser.empty.title")} description={t("hideout.browser.empty.hint")} smallDescription />
            )}
            {status === "ready" && hideouts.length > 0 && shown.length === 0 && (
              <EmptyState icon="solar:magnifer-bold" message={t("hideout.browser.no_match", { search })} />
            )}
            {studio && (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(236px,1fr))] gap-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
                {shown.map((listing) => (
                  <HideoutCard key={listing.id} listing={listing} studio={studio} lifted={opened?.listing.id === listing.id} onOpen={setOpened} />
                ))}
              </div>
            )}
          </div>
        </Page>
      </div>
      {opened && studio && (
        <OpenHideout
          key={opened.listing.id}
          card={opened}
          studio={studio}
          awake={awake}
          calm={calm}
          onClosed={() => setOpened(null)}
          onEnter={onEnter && ((world) => onEnter(opened.listing, world))}
        />
      )}
    </div>
  );
}

export function HideoutBrowser({ onBack, onEnter }: HideoutBrowserProps) {
  const { t } = useTranslation();
  const [broken, setBroken] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const noPicture = (
    <Page onBack={onBack}>
      <EmptyState icon="solar:danger-triangle-bold" message={t("hideout.browser.unsupported.title")} description={t("hideout.browser.unsupported.hint")} smallDescription />
    </Page>
  );
  if (!canUnpack) return noPicture;
  if (broken) {
    const restart = () => {
      setBroken(false);
      setAttempt(attempt + 1);
    };
    return (
      <Page onBack={onBack}>
        <Unreachable onRetry={restart} />
      </Page>
    );
  }
  return (
    <WebGLBoundary label="hideout browser" fallback={noPicture}>
      <Hideouts key={attempt} onBack={onBack} onEnter={onEnter} onBroken={() => setBroken(true)} />
    </WebGLBoundary>
  );
}
