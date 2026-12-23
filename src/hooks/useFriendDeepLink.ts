import { useTranslation } from "react-i18next";
import { toast } from "../components/ui/GlobalToaster";
import { useFriendsStore } from "../store/friends-store";
import { useMinecraftAuthStore } from "../store/minecraft-auth-store";
import { translateApiError } from "../utils/nrc-error-translations";
import { useConfirmDialog } from "./useConfirmDialog";
import { useDeepLinkHandler } from "./useDeepLinkHandler";

export const friendLink = (username: string) => `norisk://friend/${username}`;

export function useFriendDeepLink() {
  const { t } = useTranslation();
  const { confirm, confirmDialog } = useConfirmDialog();

  const requestFriend = async (name: string) => {
    const { friends, sendRequest, loadPendingRequests } = useFriendsStore.getState();
    const isSameName = (other?: string) => other?.toLowerCase() === name.toLowerCase();

    if (isSameName(useMinecraftAuthStore.getState().activeAccount?.username)) {
      toast.info(t("deep_link.friend.own_link"));
      return;
    }
    if (friends.some((friend) => isSameName(friend.username))) {
      toast.info(t("deep_link.friend.already_friends", { name }));
      return;
    }

    const confirmed = await confirm({
      title: t("deep_link.friend.title", { name }),
      message: t("deep_link.friend.description", { name }),
      confirmText: t("friends.add_friend"),
      icon: "solar:user-plus-bold",
    });
    if (!confirmed) return;

    try {
      await sendRequest(name);
      toast.success(t("friends.request_sent_to", { name }));
      void loadPendingRequests();
    } catch (e) {
      toast.error(translateApiError(e, t("friends.send_request_failed")));
    }
  };

  useDeepLinkHandler<{ username: string }>("deep-link-friend-request", ({ username }) => void requestFriend(username));

  return confirmDialog;
}
