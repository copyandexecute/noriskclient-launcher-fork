import { useState } from "react";
import { Icon } from "@iconify/react";
import { cn } from "../../lib/utils";

interface NewsCardProps {
  title: string;
  imageUrl: string;
  onOpen?: () => void;
}

export function NewsCard({ title, imageUrl, onOpen }: NewsCardProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(imageUrl) && imageUrl !== failedUrl;
  const Wrapper = onOpen ? "button" : "div";
  return (
    <Wrapper
      {...(onOpen ? { type: "button" as const, onClick: onOpen } : {})}
      title={title}
      className={cn(
        "radius-inner group flex w-full shrink-0 flex-col overflow-hidden rounded-lg border border-white/10 bg-white/[0.04] text-left outline-none transition-colors duration-200",
        onOpen && "cursor-pointer hover:border-[var(--accent)] hover:bg-white/[0.08] focus-visible:border-[var(--accent)]",
      )}
    >
      <span className="relative block w-full overflow-hidden pt-[56.25%]">
        {showImage ? (
          <img
            src={imageUrl}
            alt=""
            className={cn(
              "absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out",
              onOpen && "motion-safe:group-hover:scale-105",
            )}
            loading="lazy"
            onError={() => setFailedUrl(imageUrl)}
          />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center bg-white/5">
            <Icon icon="pixel:newspaper-solid" className="h-8 w-8 text-white/50" />
          </span>
        )}
      </span>
      <span className="flex w-full items-center gap-2 px-3 py-2.5">
        <span className="min-w-0 flex-1 truncate font-smallcaps text-base leading-none text-white/85 group-hover:text-white">
          {title}
        </span>
        {onOpen && (
          <Icon
            icon="solar:arrow-right-up-linear"
            className="h-4 w-4 shrink-0 text-white/40 transition-[color,transform] duration-200 group-hover:text-white motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5"
          />
        )}
      </span>
    </Wrapper>
  );
}
