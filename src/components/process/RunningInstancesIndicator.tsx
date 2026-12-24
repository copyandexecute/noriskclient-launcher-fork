import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import * as ProcessService from "../../services/process-service";
import type { ProcessMetadata } from "../../types/processState";
import { HeaderIconButton } from "../header/HeaderIconButton";
import { Button } from "../ui/buttons/Button";
import { invoke } from "@tauri-apps/api/core";

export function RunningInstancesIndicator() {
  const { t } = useTranslation();
  const [processes, setProcesses] = useState<ProcessMetadata[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchProcesses = useCallback(async () => {
    try {
      const fetchedProcesses = await ProcessService.getRunningProcesses();
      setProcesses(fetchedProcesses);
    } catch (err) {
      console.error(err);
      setProcesses([]);
    } finally {
      if (isLoading) setIsLoading(false);
    }
  }, [isLoading]);

  useEffect(() => {
    fetchProcesses();

    const intervalId = setInterval(fetchProcesses, 5000);

    return () => {
      clearInterval(intervalId);
    };
  }, [fetchProcesses]);

  const handleOpenLogWindow = async () => {
    try {
      await invoke("open_minecraft_log_window", { crashedProcess: null });
    } catch (err) {
      console.error("Failed to open log window:", err);
    }
  };

  const instanceCount = processes.length;
  const hasInstances = instanceCount > 0;

  if (!hasInstances) {
    return (
      <HeaderIconButton
        icon="solar:monitor-bold"
        label={isLoading ? t("instances.loading") : t("instances.no_instances")}
        onClick={handleOpenLogWindow}
      />
    );
  }

  return (
    <Button
      variant="success"
      size="sm"
      onClick={handleOpenLogWindow}
      icon={<Icon icon="solar:monitor-bold" className="w-4 h-4" />}
      className="h-10 min-w-28 max-w-full shrink-[9999]"
      contentClassName="truncate"
    >
      {`${instanceCount} ${t("common.instance", { count: instanceCount })}`}
    </Button>
  );
}
