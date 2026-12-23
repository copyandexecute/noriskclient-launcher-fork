import { useState } from "react";
import { useWindowFocus } from "../../hooks/useWindowFocus";
import { randomSplashText } from "../../lib/splash-texts";
import { cn } from "../../lib/utils";
import { paintsOnCpu } from "../../utils/platform";

export function SplashText({ className }: { className?: string }) {
  const [text] = useState(randomSplashText);
  const isWindowFocused = useWindowFocus();

  return (
    <div className={cn("pointer-events-none select-none -rotate-[20deg]", className)}>
      <span
        className={cn(
          "block whitespace-nowrap font-minecraft text-base xl:text-xl text-[#ffff00] [text-shadow:2px_2px_0_#3f3f00]",
          !paintsOnCpu() && "motion-safe:animate-splash",
        )}
        style={{ animationPlayState: isWindowFocused ? "running" : "paused" }}
      >
        {text}
      </span>
    </div>
  );
}
