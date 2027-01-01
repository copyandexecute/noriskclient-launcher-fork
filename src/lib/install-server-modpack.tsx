import { listen } from "@tauri-apps/api/event";
import { toast } from "react-hot-toast";
import i18n from "../i18n/i18n";
import { ProgressToast } from "../components/ui/ProgressToast";
import { ModrinthService } from "../services/modrinth-service";
import { EventType, type EventPayload } from "../types/events";
import type { ModrinthServer, ModrinthServerContent } from "../types/modrinth-servers";
import { parseErrorMessage } from "../utils/error-utils";

type ServerModpack = Extract<ModrinthServerContent, { kind: "modpack" }>;

async function primaryFileOf(pack: ServerModpack) {
  const versions = await ModrinthService.getModVersions(pack.project_id);
  const files = versions.find((version) => version.id === pack.version_id)?.files ?? [];
  const file = files.find((candidate) => candidate.primary) ?? files[0];
  if (!file) throw new Error(i18n.t("content.install.modpack_no_versions"));
  return file;
}

export async function installServerModpack(server: ModrinthServer, pack: ServerModpack): Promise<string | null> {
  const title = pack.project_name ?? server.name;
  const eventId = crypto.randomUUID();
  const toastId = `install-${eventId}`;
  const showProgress = (progress: number) =>
    toast.custom(
      () => <ProgressToast message={i18n.t("modrinth.servers.installing", { name: title })} progress={progress} />,
      { id: toastId, duration: Infinity },
    );

  showProgress(0);
  const unlisten = await listen<EventPayload>("state_event", ({ payload }) => {
    if (payload.event_type === EventType.TaskProgress && payload.event_id === eventId) {
      showProgress((payload.progress ?? 0) * 100);
    }
  });
  try {
    const file = await primaryFileOf(pack);
    const profileId = await ModrinthService.downloadAndInstallModpack(
      pack.project_id,
      pack.version_id,
      file.filename,
      file.url,
      pack.project_icon ?? server.icon_url ?? undefined,
      file.size,
      eventId,
    );
    toast.success(i18n.t("content.install.modpack_success", { title }), { id: toastId, duration: 3000 });
    return profileId;
  } catch (error) {
    toast.error(i18n.t("content.install.modpack_error", { title, error: parseErrorMessage(error) }), { id: toastId, duration: 6000 });
    return null;
  } finally {
    unlisten();
  }
}
