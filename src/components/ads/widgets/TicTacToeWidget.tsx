import { useState } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { useThemeStore } from "../../../store/useThemeStore";
import { EMPTY_BOARD, PLAYER, outcomeOf, playRound, winningLine } from "./tic-tac-toe";

export function TicTacToeWidget() {
  const { t } = useTranslation();
  const accent = useThemeStore((state) => state.accentColor.value);
  const [board, setBoard] = useState(EMPTY_BOARD);
  const [score, setScore] = useState({ won: 0, lost: 0, draw: 0 });
  const line = winningLine(board);
  const outcome = outcomeOf(board);

  const press = (cell: number) => {
    const next = playRound(board, cell);
    const result = outcomeOf(next);
    setBoard(next);
    if (result) setScore({ ...score, [result]: score[result] + 1 });
  };

  return (
    <div className="h-full flex flex-col gap-1.5 font-minecraft">
      <div className="flex items-center justify-between h-6 shrink-0 text-sm text-white/70">
        <span className="truncate">{t(`rail_widgets.tic_tac_toe.${outcome ?? "your_turn"}`)}</span>
        <span className="flex items-center gap-2 shrink-0">
          <span className="tabular-nums text-white/40">
            {score.won} : {score.lost}
          </span>
          <button
            onClick={() => setBoard(EMPTY_BOARD)}
            aria-label={t("rail_widgets.tic_tac_toe.new_game")}
            title={t("rail_widgets.tic_tac_toe.new_game")}
            className="w-6 h-6 flex items-center justify-center rounded text-white/50 hover:text-white hover:bg-white/10"
            style={outcome ? { background: `${accent}50`, color: "white" } : undefined}
          >
            <Icon icon="solar:refresh-bold" className="w-4 h-4" />
          </button>
        </span>
      </div>
      <div className="flex-1 min-h-0 grid grid-cols-3 grid-rows-3 gap-1">
        {board.map((mark, cell) => (
          <button
            key={cell}
            onClick={() => press(cell)}
            disabled={mark !== null || outcome !== null}
            aria-label={`${cell + 1}${mark ? `: ${mark}` : ""}`}
            className="rounded bg-white/5 enabled:hover:bg-white/15 text-3xl leading-none transition-colors"
            style={{
              color: mark === PLAYER ? accent : "white",
              background: line?.includes(cell) ? `${accent}50` : undefined,
            }}
          >
            {mark}
          </button>
        ))}
      </div>
    </div>
  );
}
