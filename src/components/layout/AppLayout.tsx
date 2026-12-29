import { type ReactNode, useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { Icon } from "@iconify/react";
import { WindowControls } from "../ui/WindowControls";

import { VerticalNavbar } from ".././navigation/VerticalNavbar";
import { UserProfileBar } from ".././header/UserProfileBar";
import { NavigationHistory } from "../ui/NavigationHistory";
import { useThemeStore } from "../../store/useThemeStore";
import { LauncherBackdrop, useLauncherSurface } from "./LauncherBackdrop";
import * as ConfigService from "../../services/launcher-config-service";
import { SocialsModal } from "../modals/SocialsModal";
import { AdRailLayout } from "../ads/AdRail";
import { AdConsentOverlay } from "../ads/AdConsentOverlay";
import { AdOptInDialog } from "../ads/AdOptInDialog";
import { useLauncherAdsStore } from "../../store/launcher-ads-store";
import { useMinecraftAuthStore } from "../../store/minecraft-auth-store";
// TODO: Re-enable when WebSocket is stable
import { useLiveConnection } from "../../hooks/useLiveConnection";
import { useFriendsStore } from "../../store/friends-store";
import { useClipsStore } from "../../store/clips-store";
import { closeClipEditorThen } from "../../services/clip-service";
import { useChatStore } from "../../store/chat-store";
import { checkUpdateAvailable, downloadAndInstallUpdate, getLauncherUpdate } from "../../services/nrc-service";
import type { LauncherUpdate } from "../../types/updater";
import { listen } from "@tauri-apps/api/event";
import { useUpdateReminder } from "../../hooks/use-update-reminder";
import { ProfileWizardV2Modal } from "../modals/ProfileWizardV2Modal";
import { ProfileSettingsModal } from "../modals/ProfileSettingsModal";
import { SettingsModal } from "../modals/SettingsModal";
import { ProfileDuplicateModal } from "../modals/ProfileDuplicateModal";
import { exit } from '@tauri-apps/plugin-process';
import { Tooltip } from "../ui/Tooltip";
import { HeaderInfoCarousel } from "../header/HeaderInfoCarousel";
import { toast } from 'react-hot-toast';
import { useTranslation } from "react-i18next";
import { parseErrorMessage } from "../../utils/error-utils";
import { isMobile } from "../../lib/platform";
import { McRealOverlay } from "../mcreal/McRealOverlay";
import { useMcRealOverlayStore } from "../../store/mcreal-overlay-store";
import { perAccount } from "../account/perAccount";

const AccountSocialsModal = perAccount(SocialsModal);

const updateTooltip = (update: LauncherUpdate) => {
  if (update.from_store) return 'header.update.tooltip_store';
  return update.ready ? 'header.update.tooltip_ready' : 'header.update.tooltip_available';
};

const navItemOf = (path: string) => {
  const section = path.split("/")[0];
  return section === "profilesv2" ? "profiles" : section;
};

interface AppLayoutProps {
  children: ReactNode;
  activeTab: string;
  onNavChange: (tabId: string) => void;
}


export function AppLayout({
  children,
  activeTab,
  onNavChange,
}: AppLayoutProps) {
  const { t } = useTranslation();
  const launcherRef = useRef<HTMLDivElement>(null);
  const { style: surfaceStyle, shouldShowEffects } = useLauncherSurface(activeTab);

  const mcRealOpen = useMcRealOverlayStore((state) => state.open);
  const closeMcReal = useMcRealOverlayStore((state) => state.hide);
  const clipsEnabled = useClipsStore((state) => state.enabled);
  const refreshClips = useClipsStore((state) => state.refresh);

  useEffect(() => {
    if (!isMobile) void refreshClips();
  }, [refreshClips]);

  const navItems = [
    { id: "play", icon: "solar:play-bold", label: t("nav.play") },
    { id: "profiles", icon: "solar:user-id-bold", label: t("nav.profiles") },
    { id: "mods", icon: "solar:widget-bold", label: t("nav.mods") },
    { id: "skins", icon: "solar:emoji-funny-circle-bold", label: t("nav.skins") },
    { id: "capes", icon: "solar:shop-bold", label: t("nav.capes") },
    ...(clipsEnabled
      ? [{ id: "clips", icon: "solar:videocamera-record-bold", label: t("nav.clips") }]
      : []),
    // DISABLED: Advent Calendar (seasonal feature)
    // { id: "advent-calendar", icon: "solar:gift-bold", label: t("nav.advent") },
    { id: "settings", icon: "solar:settings-bold", label: t("nav.settings"), isAction: true },
  ];
  const { loadCurrentUser, loadFriends, loadPendingRequests } = useFriendsStore();
  const { loadChats } = useChatStore();
  const refreshAds = useLauncherAdsStore((state) => state.refresh);
  const activeAccountId = useMinecraftAuthStore((state) => state.activeAccount?.id);

  useEffect(() => {
    void refreshAds();
  }, [refreshAds, activeAccountId]);

  useLiveConnection(activeAccountId);

  useEffect(() => {
    const initFriends = async () => {
      try {
        await loadCurrentUser();
        await loadFriends();
        await Promise.all([loadChats(), loadPendingRequests()]);
      } catch (e) {
        // Silently fail - user might not be logged in yet
      }
    };
    initFriends();
  }, []);



  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from(launcherRef.current, {
        opacity: 0,
        scale: 0.95,
        duration: 0.8,
        ease: "power3.out",
      });
    });

    const quitListener = listen("quit_requested", () => {
      closeClipEditorThen(() => exit(0)).catch(() => exit(0));
    });
    quitListener.catch((error) => console.error("Failed to listen for quit:", error));

    return () => {
      quitListener.then((stop) => stop()).catch(() => {});
      ctx.revert();
    };
  }, []);


  return (
    <div
      ref={launcherRef}
      className="relative isolate flex h-screen w-full overflow-hidden border border-white/10"
      style={surfaceStyle}
    >
      {mcRealOpen && <McRealOverlay onClose={closeMcReal} />}

      <VerticalNavbar
        items={navItems}
        activeItem={navItemOf(activeTab)}
        onItemClick={onNavChange}
        className="z-10 h-full"
      />

      <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <HeaderBar />

        <div className="relative flex-1 overflow-hidden mb-2 mr-2 rounded-lg border border-white/10 bg-black/25">
          <LauncherBackdrop activeTab={activeTab} showEffects={shouldShowEffects} />

          <div className="relative z-10 h-full overflow-hidden custom-scrollbar">
            <AdRailLayout>{children}</AdRailLayout>
          </div>
        </div>
      </div>
      {/* Global Modals Portal */}
      <AccountSocialsModal />
      <ProfileWizardV2Modal />
      <ProfileSettingsModal />
      <SettingsModal />
      <ProfileDuplicateModal />
      <AdConsentOverlay />
      <AdOptInDialog />
    </div>
  );
}

function HeaderBar() {
  const { t } = useTranslation();
  const accentColor = useThemeStore((state) => state.accentColor);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [availableUpdate, setAvailableUpdate] = useState<LauncherUpdate | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  const handleUpdateClick = async () => {
    if (isUpdating) return; // Prevent multiple simultaneous downloads

    if (availableUpdate?.from_store) {
      downloadAndInstallUpdate().catch((err) => {
        toast.error(t('header.update.failed', { error: parseErrorMessage(err) }));
      });
      return;
    }

    setIsUpdating(true);
    try {
      await toast.promise(
        downloadAndInstallUpdate(),
        {
          loading: t('header.update.downloading'),
          success: t('header.update.success'),
          error: (err) => t('header.update.failed', { error: parseErrorMessage(err) }),
        }
      );
    } catch (error) {
      console.error("Failed to download and install update:", error);
      // Toast error is already handled by the promise toast
    } finally {
      setIsUpdating(false);
    }
  };

  useEffect(() => {
    const fetchVersion = async () => {
      try {
        const fetchedVersion = await ConfigService.getAppVersion();
        setAppVersion(fetchedVersion);
      } catch (error) {
        console.error("Failed to fetch app version:", error);
        setAppVersion("?.?.?");
      }
    };

  const checkForUpdates = async () => {
    try {
      const ready = await getLauncherUpdate();
      if (ready) {
        setAvailableUpdate(ready);
        return;
      }
      const updateInfo = await checkUpdateAvailable();
      if (updateInfo) {
        setAvailableUpdate((current) => current ?? { ...updateInfo, ready: false });
      }
    } catch (error) {
      console.error("Failed to check for updates:", error);
      // Don't show error to user, just silently fail
    }
  };

    fetchVersion();
    checkForUpdates();

    const unlisten = listen<LauncherUpdate>("launcher_update", (event) => {
      setAvailableUpdate(event.payload);
    });

    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  useUpdateReminder(availableUpdate, handleUpdateClick);

  return (
    <div
      className="flat-surface z-10 flex h-16 shrink-0 items-center justify-between gap-4 pl-3 pr-5"
      data-tauri-drag-region
    >
      <div className="flex shrink-0 items-center gap-3" data-tauri-drag-region>
        <NavigationHistory />

        <div className="flex items-center gap-3" data-tauri-drag-region>
          <h1 className="font-smallcaps text-xl leading-none" data-tauri-drag-region>
            NoRiskClient
          </h1>
          <HeaderInfoCarousel version={appVersion} />
          {availableUpdate && (
            <Tooltip content={isUpdating ? t('header.update.tooltip_updating') : t(updateTooltip(availableUpdate), { version: availableUpdate.version })}>
              <div
                className={isUpdating ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}
                onClick={handleUpdateClick}
              >
                <Icon
                  icon="solar:download-minimalistic-bold"
                  className={`w-6 h-6 transition-colors ${isUpdating ? 'animate-pulse' : ''}`}
                  style={{
                    color: accentColor.value,
                  }}
                />
              </div>
            </Tooltip>
          )}
        </div>
      </div>

      <div className="flex min-w-0 items-center gap-4">
        <UserProfileBar className="min-w-0" />

        <WindowControls className="ml-2 shrink-0" />
      </div>
    </div>
  );
}

