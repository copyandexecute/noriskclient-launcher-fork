import { useEffect, useState } from "react";
import { useProfileLaunch } from "../../hooks/useProfileLaunch";
import { takeStartupProfile } from "../../services/startup-service";

export function StartupLaunch() {
  const [profileId, setProfileId] = useState<string | null>(null);

  useEffect(() => {
    takeStartupProfile()
      .then((id) => id && setProfileId(id))
      .catch((error) => console.error("[StartupLaunch] Failed to read the startup profile:", error));
  }, []);

  return profileId ? <LaunchOnce profileId={profileId} /> : null;
}

function LaunchOnce({ profileId }: { profileId: string }) {
  const { handleLaunch } = useProfileLaunch({ profileId });

  useEffect(() => {
    handleLaunch();
  }, []);

  return null;
}
