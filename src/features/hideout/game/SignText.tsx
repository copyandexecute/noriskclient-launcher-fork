import { useEffect, useState } from "react";
import { Icon } from "@iconify/react";
import { glassSurface } from "../../../mobile/glass";
import { useThemeStore } from "../../../store/useThemeStore";
import { finishTyping, readOn, useHideoutGame } from "./store";

const LETTER_MS = 26;

export function SignText() {
  const reading = useHideoutGame((state) => state.reading);
  if (!reading) return null;
  return <TextBox key={reading.page} text={reading.pages[reading.page]} typed={reading.typed} />;
}

function TextBox({ text, typed }: { text: string; typed: boolean }) {
  const accent = useThemeStore((state) => state.accentColor.value);
  const [letters, setLetters] = useState(0);

  useEffect(() => {
    if (typed) return;
    const timer = window.setInterval(() => setLetters((count) => count + 1), LETTER_MS);
    return () => window.clearInterval(timer);
  }, [typed]);

  useEffect(() => {
    if (!typed && letters >= text.length) finishTyping();
  }, [letters, text, typed]);

  const shown = typed ? text.length : letters;
  return (
    <button
      type="button"
      onClick={readOn}
      style={glassSurface(accent, "solid")}
      className="themed-radius hideout-pop pointer-events-auto relative min-h-[6.5rem] w-full max-w-xl px-5 py-4 text-left font-minecraft text-lg normal-case leading-relaxed text-white"
    >
      <span className="whitespace-pre-line">{text.slice(0, shown)}</span>
      <span aria-hidden className="invisible whitespace-pre-line">
        {text.slice(shown)}
      </span>
      {typed && <Icon icon="solar:alt-arrow-down-bold" className="hideout-more absolute bottom-3 right-4 h-4 w-4" />}
    </button>
  );
}
