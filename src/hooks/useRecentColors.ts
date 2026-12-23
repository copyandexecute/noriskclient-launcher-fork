import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "nrc-skin-editor-colors";
const MAX_COLORS = 16;
const HEX_COLOR = /^#[0-9A-F]{6}$/;

function readColors(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(stored)) return [];
    return stored.filter((color) => typeof color === "string" && HEX_COLOR.test(color)).slice(0, MAX_COLORS);
  } catch {
    return [];
  }
}

export function useRecentColors() {
  const [colors, setColors] = useState(readColors);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(colors));
    } catch {
      return;
    }
  }, [colors]);

  const remember = useCallback((color: string) => {
    setColors((known) => (known.includes(color) ? known : [color, ...known].slice(0, MAX_COLORS)));
  }, []);

  return { colors, remember };
}
