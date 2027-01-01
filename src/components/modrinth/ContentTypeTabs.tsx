import { useTranslation } from "react-i18next";
import type { ModrinthProjectType } from "../../types/modrinth";
import { GroupTabs, type GroupTab } from "../ui/GroupTabs";

export const SERVERS_TAB = "servers";

interface ContentTypeTabsProps {
  types: ModrinthProjectType[];
  active: ModrinthProjectType | typeof SERVERS_TAB;
  onTypeChange: (type: ModrinthProjectType) => void;
  onShowServers?: () => void;
}

export function ContentTypeTabs({ types, active, onTypeChange, onShowServers }: ContentTypeTabsProps) {
  const { t } = useTranslation();
  const groups: GroupTab[] = types.map((type) => ({
    id: type,
    name: type.charAt(0).toUpperCase() + type.slice(1) + "s",
    count: 0,
  }));
  if (onShowServers) groups.push({ id: SERVERS_TAB, name: t("modrinth.servers.tab"), count: 0 });

  return (
    <GroupTabs
      groups={groups}
      activeGroup={active}
      onGroupChange={(id) => (id === SERVERS_TAB ? onShowServers?.() : onTypeChange(id as ModrinthProjectType))}
      showAddButton={false}
    />
  );
}
