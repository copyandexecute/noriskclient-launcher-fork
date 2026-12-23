import { useEffect, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import { cn } from "../../lib/utils";
import { useThemeStore } from "../../store/useThemeStore";
import { Button } from "./buttons/Button";
import { createRadiusStyle } from "./design-system";

interface ScrollToTopButtonProps {
  scroller: RefObject<HTMLElement>;
}

export function ScrollToTopButton({ scroller }: ScrollToTopButtonProps) {
  const { t } = useTranslation();
  const isAnimated = useThemeStore((state) => state.isBackgroundAnimationEnabled);
  const borderRadius = useThemeStore((state) => state.borderRadius);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    let previousTop = element.scrollTop;
    const handleScroll = () => {
      const top = element.scrollTop;
      if (top === previousTop) return;
      setIsVisible(top < previousTop && top > element.clientHeight);
      previousTop = top;
    };
    element.addEventListener("scroll", handleScroll, { passive: true });
    return () => element.removeEventListener("scroll", handleScroll);
  }, [scroller]);

  return (
    <div
      className={cn(
        "absolute top-4 inset-x-0 z-30 flex justify-center pointer-events-none",
        isAnimated && "transition-all duration-200",
        !isVisible && "invisible opacity-0 -translate-y-full",
      )}
    >
      <div className="pointer-events-auto bg-black/80" style={createRadiusStyle(borderRadius)}>
        <Button
          size="xs"
          icon={<Icon icon="solar:alt-arrow-up-bold" className="w-4 h-4" />}
          onClick={() => scroller.current?.scrollTo({ top: 0, behavior: isAnimated ? "smooth" : "auto" })}
        >
          {t("common.scroll_to_top")}
        </Button>
      </div>
    </div>
  );
}
