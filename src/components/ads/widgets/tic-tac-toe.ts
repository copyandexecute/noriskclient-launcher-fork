export type Mark = "X" | "O";
export type Board = readonly (Mark | null)[];
export type Outcome = "won" | "lost" | "draw";

export const PLAYER: Mark = "X";
export const COMPUTER: Mark = "O";
export const EMPTY_BOARD: Board = Array<null>(9).fill(null);

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function winningLine(board: Board): number[] | null {
  return LINES.find(([a, b, c]) => board[a] !== null && board[a] === board[b] && board[a] === board[c]) ?? null;
}

export function outcomeOf(board: Board): Outcome | null {
  const line = winningLine(board);
  if (line) return board[line[0]] === PLAYER ? "won" : "lost";
  return board.includes(null) ? null : "draw";
}

function place(board: Board, cell: number, mark: Mark): Board {
  return board.map((current, index) => (index === cell ? mark : current));
}

function computerCell(board: Board, random: () => number): number {
  const free = board.flatMap((mark, index) => (mark === null ? [index] : []));
  const finishes = (mark: Mark) => free.find((cell) => winningLine(place(board, cell, mark)));
  return finishes(COMPUTER) ?? finishes(PLAYER) ?? free[Math.floor(random() * free.length)];
}

export function playRound(board: Board, cell: number, random: () => number = Math.random): Board {
  if (board[cell] !== null || outcomeOf(board)) return board;
  const afterPlayer = place(board, cell, PLAYER);
  if (outcomeOf(afterPlayer)) return afterPlayer;
  return place(afterPlayer, computerCell(afterPlayer, random), COMPUTER);
}
