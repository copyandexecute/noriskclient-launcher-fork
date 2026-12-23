import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Icon } from "@iconify/react";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { useConfirmDialog } from "../../hooks/useConfirmDialog";
import {
  ALL,
  filterItems,
  itemKey,
  NO_FILTERS,
  toLinkList,
  valuesOf,
  type Collection,
  type CollectionFilters,
  type CollectionItem,
} from "../../lib/collections";
import { loaderLabel } from "../../lib/loader-icons";
import { loadItems } from "../../services/collections-service";
import { useCollectionsStore } from "../../store/collections-store";
import { ActionButton } from "../ui/ActionButton";
import { EmptyState } from "../ui/EmptyState";
import { FilterDropdown } from "../ui/FilterDropdown";
import { GroupTabs } from "../ui/GroupTabs";
import { SearchStyleInput } from "../ui/Input";
import { CollectionItemRow } from "./CollectionItemRow";
import { ImportCollectionModal } from "./ImportCollectionModal";

const MINECRAFT_RELEASE = /^\d+\.\d+(\.\d+)?$/;

export function CollectionsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { confirm, confirmDialog } = useConfirmDialog();
  const { collections, createCollection, renameCollection, deleteCollection } = useCollectionsStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [importing, setImporting] = useState(false);
  const active = collections.find((entry) => entry.id === searchParams.get("id")) ?? collections[0];

  const setActiveId = (id: string) => setSearchParams({ id }, { replace: true });

  const askName = async (title: string, current = ""): Promise<string | null> => {
    const answer = await confirm({
      title,
      type: "input",
      inputPlaceholder: t("collections.name"),
      inputInitialValue: current,
      inputRequired: true,
    });
    return typeof answer === "string" ? answer.trim() : null;
  };

  const create = async () => {
    const name = await askName(t("collections.new"));
    if (name) setActiveId(createCollection(name));
  };

  const rename = async (collection: Collection) => {
    const name = await askName(t("collections.rename"), collection.name);
    if (name) renameCollection(collection.id, name);
  };

  const remove = async (collection: Collection) => {
    const confirmed = await confirm({
      title: t("collections.delete"),
      message: t("collections.delete_message", { name: collection.name, count: collection.items.length }),
      confirmText: t("common.delete"),
      type: "danger",
    });
    if (confirmed) deleteCollection(collection.id);
  };

  const exportList = async (collection: Collection) => {
    await writeText(toLinkList(collection));
    toast.success(t("collections.exported", { name: collection.name }));
  };

  return (
    <div className="h-full flex flex-col overflow-hidden p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <button
          onClick={() => navigate("/mods")}
          className="flex items-center gap-2 text-white/70 hover:text-white font-minecraft transition-colors"
        >
          <Icon icon="solar:arrow-left-bold" className="w-5 h-5" />
          <span>{t("common.back")}</span>
        </button>
        <div className="flex items-center gap-1">
          {active && (
            <>
              <ActionButton icon="solar:pen-bold" variant="icon-only" tooltip={t("collections.rename")} onClick={() => rename(active)} size="sm" />
              <ActionButton icon="solar:trash-bin-trash-bold" variant="icon-only" tooltip={t("collections.delete")} onClick={() => remove(active)} size="sm" />
              <ActionButton
                icon="solar:export-bold"
                label={t("collections.export")}
                tooltip={t("collections.export_hint")}
                disabled={active.items.length === 0}
                onClick={() => exportList(active)}
                size="sm"
              />
            </>
          )}
          <ActionButton icon="solar:import-bold" label={t("collections.import")} onClick={() => setImporting(true)} size="sm" />
        </div>
      </div>

      <GroupTabs
        groups={collections.map(({ id, name, items }) => ({ id, name: `${name} (${items.length})`, count: items.length }))}
        activeGroup={active?.id ?? ""}
        onGroupChange={setActiveId}
        onAddGroup={create}
        addButtonText={t("collections.new")}
      />

      {active && active.items.length > 0 ? (
        <CollectionContent key={active.id} collection={active} />
      ) : (
        <EmptyState icon="solar:bookmark-bold" message={t("collections.empty")} description={t("collections.empty_hint")} smallDescription />
      )}

      {importing && (
        <ImportCollectionModal
          onClose={() => setImporting(false)}
          onImported={(id) => {
            setImporting(false);
            setActiveId(id);
          }}
        />
      )}
      {confirmDialog}
    </div>
  );
}

function useFreshItems({ id, items }: Collection) {
  useEffect(() => {
    loadItems(items)
      .then((fresh) => useCollectionsStore.getState().refreshItems(id, fresh))
      .catch((error) => console.warn("[Collections] Could not refresh the projects:", error));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
}

function CollectionContent({ collection }: { collection: Collection }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toggleItem = useCollectionsStore((state) => state.toggleItem);
  const [filters, setFilters] = useState<CollectionFilters>(NO_FILTERS);
  const { items } = collection;
  useFreshItems(collection);

  const visible = useMemo(() => filterItems(items, filters), [items, filters]);
  const choices = useMemo(() => {
    const options = (read: (item: CollectionItem) => string[], label = (value: string) => value) =>
      valuesOf(items, read).map((value) => ({ value, label: label(value) }));
    return {
      projectType: options((item) => [item.projectType], (value) => t(`collections.type.${value}`)),
      source: options((item) => [item.source]),
      gameVersion: options((item) => item.gameVersions.filter((version) => MINECRAFT_RELEASE.test(version))).reverse(),
      loader: options((item) => item.loaders, loaderLabel),
      environment: ["client", "server"].map((value) => ({ value, label: t(`modrinth.${value}`) })),
      category: options((item) => item.categories, (value) => value.replace(/-/g, " ")),
    };
  }, [items, t]);

  const dropdown = (field: keyof typeof choices) => (
    <FilterDropdown
      key={field}
      className="min-w-0"
      options={[{ value: ALL, label: t(`collections.filter.${field}`) }, ...choices[field]]}
      value={filters[field]}
      onChange={(value) => setFilters((current) => ({ ...current, [field]: value }))}
    />
  );

  const open = (item: CollectionItem) =>
    navigate(`/mods/${item.source.toLowerCase()}/${item.id}?type=${item.projectType}`);

  return (
    <>
      <div className="mb-3 space-y-2">
        <SearchStyleInput
          value={filters.search}
          onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
          placeholder={t("collections.search")}
        />
        <div className="grid grid-cols-3 gap-2">{(Object.keys(choices) as (keyof typeof choices)[]).map(dropdown)}</div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-1.5 pr-1">
        {visible.map((item) => (
          <CollectionItemRow
            key={itemKey(item)}
            item={item}
            onOpen={() => open(item)}
            onRemove={() => toggleItem(collection.id, item)}
          />
        ))}
        {visible.length === 0 && (
          <p className="p-4 text-center text-sm text-gray-400 font-minecraft">{t("collections.no_match")}</p>
        )}
      </div>
    </>
  );
}
