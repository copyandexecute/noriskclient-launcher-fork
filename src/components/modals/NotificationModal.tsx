import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/buttons/Button";
import { useNotificationStore, useUnreadCount } from "../../store/notification-store";
import { getNotificationMessage, getNotificationNote } from "../../types/notification";
import { timeAgo } from "../../utils/time-utils";
import type { FollowNotice } from "../../lib/followed-projects";
import { noticeText } from "../../services/followed-projects-service";
import { useFollowedProjectsStore, useUnreadNoticeCount } from "../../store/followed-projects-store";
import { SegmentedControl } from "../ui/SegmentedControl";
import { FollowedProjectsTab } from "./FollowedProjectsTab";

type NotificationTab = "messages" | "followed";

interface NotificationEntry {
  id: string;
  message: string;
  note?: string | null;
  createdAt?: string;
  seen: boolean;
  onRead: () => void;
  onOpen?: () => void;
}

const timeOf = (entry: NotificationEntry): number => (entry.createdAt ? new Date(entry.createdAt).getTime() : 0);

export function NotificationModal() {
  const { t } = useTranslation();
  const { notifications, isModalOpen, closeModal, markAllAsRead, markAsRead, isLoading } = useNotificationStore();
  const unreadMessages = useUnreadCount();
  const unreadNotices = useUnreadNoticeCount();
  const { notices, markNoticeSeen, markAllNoticesSeen } = useFollowedProjectsStore();
  const navigate = useNavigate();
  const [tab, setTab] = useState<NotificationTab>("messages");

  const entries = useMemo(() => {
    const openNotice = (notice: FollowNotice) => {
      markNoticeSeen(notice.id);
      closeModal();
      navigate(`/mods/${notice.source.toLowerCase()}/${notice.projectId}?type=${notice.projectType}`);
    };
    const fromServer = notifications.map((notification): NotificationEntry => ({
      id: notification._id,
      message: getNotificationMessage(notification.notification),
      note: getNotificationNote(notification.notification),
      createdAt: notification.notification.createdAt,
      seen: notification.seen,
      onRead: () => void markAsRead(notification._id),
    }));
    const fromFollows = notices.map((notice): NotificationEntry => ({
      id: notice.id,
      message: noticeText(notice),
      createdAt: notice.createdAt,
      seen: notice.seen,
      onRead: () => markNoticeSeen(notice.id),
      onOpen: () => openNotice(notice),
    }));
    return [...fromServer, ...fromFollows].sort((a, b) => timeOf(b) - timeOf(a));
  }, [notifications, notices, markAsRead, markNoticeSeen, closeModal, navigate, t]);

  if (!isModalOpen) return null;

  const handleMarkAllRead = async () => {
    markAllNoticesSeen();
    if (unreadMessages > 0) await markAllAsRead();
  };

  return (
    <Modal
      title={t('notification_modal.title')}
      titleIcon={<Icon icon="solar:bell-bold" className="w-6 h-6" />}
      onClose={closeModal}
      width="md"
      headerActions={
        unreadMessages + unreadNotices > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleMarkAllRead}
            icon={<Icon icon="mdi:check-all" />}
          >
            {t('notification_modal.mark_all_read')}
          </Button>
        ) : undefined
      }
    >
      <div className="p-4 space-y-2 min-h-[200px] max-h-[60vh] overflow-y-auto custom-scrollbar">
        <SegmentedControl<NotificationTab>
          options={[
            { value: "messages", label: t("notification_modal.title") },
            { value: "followed", label: t("follow.tab") },
          ]}
          value={tab}
          onChange={setTab}
          stretch
          ariaLabel={t("notification_modal.title")}
        />
        {tab === "followed" ? (
          <FollowedProjectsTab />
        ) : isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Icon icon="mdi:loading" className="w-8 h-8 animate-spin text-white/50" />
          </div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-white/50">
            <Icon icon="solar:bell-off-outline" className="w-12 h-12 mb-2" />
            <p className="font-minecraft text-sm">{t('notification_modal.no_notifications')}</p>
          </div>
        ) : (
          entries.map((entry) => <NotificationItem key={entry.id} entry={entry} />)
        )}
      </div>
    </Modal>
  );
}

function NotificationItem({ entry }: Readonly<{ entry: NotificationEntry }>) {
  const { message, note, seen, createdAt, onRead, onOpen } = entry;
  const relativeTime = createdAt ? timeAgo(new Date(createdAt).getTime()) : "";

  return (
    <div
      className={`p-3 rounded-lg transition-colors flex ${
        seen
          ? "bg-black/20 border-l-4"
          : "bg-black/30 border-l-4 border-accent"
      }`}
      style={{
        borderLeftColor: seen ? "transparent" : "var(--accent-color)", // Transparent so spacing is maintained
        justifyContent: "space-between",
        alignItems: "flex-start",
      }}
    >
      <div className={onOpen ? "flex-1 cursor-pointer" : ""} onClick={onOpen}>
        <p className={`text-sm font-sans ${seen ? "text-white/60" : "text-white"}`}>
          {message}
        </p>
        {note && (
          <p className="text-xs font-sans italic text-white/60 mt-1 break-words">"{note}"</p>
        )}
        <p className="text-xs font-sans text-white/40 mt-1">{relativeTime}</p>
      </div>
      {/* Buttons/Icons */}
      <div style={{display: "flex", justifyContent: "space-between", flexDirection: "column", alignItems: "center"}}>
        {!seen && (
            <Icon
                icon="mdi:close"
                className="bold w-3 h-3 mt-1 text-accent"
                style={{ cursor: "pointer" }}
                onClick={onRead}
            />
        )}
        {false && (
            <Icon
              icon="mdi:chevron-right"
              className="w-4 h-4 mt-1 text-white/40"
            />
        )}
      </div>
    </div>
  );
}
