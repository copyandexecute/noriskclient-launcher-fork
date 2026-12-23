import { useEffect, useState } from "react";
import type { ModSides } from "../lib/mod-sides";
import { ModrinthService } from "../services/modrinth-service";

const NO_SIDES: Record<string, ModSides> = {};

export function useModSides(projectIds: string[], onError: (error: unknown) => void) {
  const [loaded, setLoaded] = useState({ key: "", sides: NO_SIDES });
  const key = [...new Set(projectIds)].sort().join("|");

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    ModrinthService.getProjectDetails(key.split("|"))
      .then((projects) => {
        if (!cancelled) setLoaded({ key, sides: Object.fromEntries(projects.map((project) => [project.id, project])) });
      })
      .catch((error) => {
        if (!cancelled) onError(error);
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return { sides: loaded.sides, loading: !!key && loaded.key !== key };
}
