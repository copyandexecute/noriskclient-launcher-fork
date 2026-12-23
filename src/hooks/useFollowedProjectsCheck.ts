import { useEffect } from "react";
import { isMobile } from "../lib/platform";
import { checkFollowedProjects } from "../services/followed-projects-service";

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

export function useFollowedProjectsCheck() {
  useEffect(() => {
    if (isMobile) return;
    void checkFollowedProjects();
    const timer = setInterval(() => void checkFollowedProjects(), CHECK_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);
}
