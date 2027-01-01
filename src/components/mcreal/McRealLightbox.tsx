import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { findMcRealPost, useMcRealStore } from "../../store/mcreal-store";
import type { McRealImageSlot, McRealPost } from "../../types/mcreal";
import { ZoomLightbox, type Point } from "../ui/ZoomLightbox";
import { McRealHeartBursts, useHeartBursts } from "./reel/McRealHeartBursts";
import { McRealRollingNumber } from "./reel/McRealRollingNumber";
import { useMcRealImage } from "./useMcRealImage";

interface McRealLightboxProps {
  post: McRealPost;
  slot: McRealImageSlot;
  onClose: () => void;
  onLike?: (post: McRealPost) => void;
  onToggleLike?: (post: McRealPost) => void;
}

export function McRealLightbox({ post: initial, slot, onClose, onLike, onToggleLike }: McRealLightboxProps) {
  const { t } = useTranslation();
  const post = useMcRealStore((state) => findMcRealPost(state, initial.id)) ?? initial;
  const image = useMcRealImage(post.id, slot, true);
  const { burstsRef, burst } = useHeartBursts();
  const liked = post.myVote === true;

  const like = (point: Point) => {
    if (!onLike) return;
    burst(point.x, point.y);
    onLike(post);
  };

  return (
    <ZoomLightbox
      src={image.url}
      onClose={onClose}
      onDoubleTap={like}
      overlay={<McRealHeartBursts ref={burstsRef} />}
      footer={
        onToggleLike && (
          <button
            type="button"
            onClick={() => onToggleLike(post)}
            aria-pressed={liked}
            aria-label={t("mcreal.vote.up")}
            className="themed-radius pointer-events-auto flex items-center gap-2 bg-white/10 px-5 py-2.5 text-white backdrop-blur-md"
          >
            <Icon icon={liked ? "solar:heart-bold" : "solar:heart-linear"} className={cn("h-7 w-7", liked && "text-red-500")} />
            <McRealRollingNumber value={post.likes} className="fw-name-lg" />
          </button>
        )
      }
    />
  );
}
