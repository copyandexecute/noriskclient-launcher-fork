import { useTranslation } from "react-i18next";
import { useNotificationStore, useUnreadCount } from "../../store/notification-store";
import { NotificationBadge } from "../ui/NotificationBadge";
import { HeaderIconButton } from "./HeaderIconButton";

export function NotificationBell() {
  const { t } = useTranslation();
  const { openModal } = useNotificationStore();
  const unreadCount = useUnreadCount();

  return (
    <HeaderIconButton icon="solar:bell-bold" label={t("header.notifications")} onClick={openModal}>
      <NotificationBadge count={unreadCount} />
    </HeaderIconButton>
  );
}
