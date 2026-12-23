import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_BOARD, outcomeOf, playRound, type Board } from "../../src/components/ads/widgets/tic-tac-toe.ts";

const board = (text: string): Board => [...text].map((c) => (c === "X" || c === "O" ? c : null));
const text = (b: Board) => b.map((mark) => mark ?? ".").join("");

test("the computer answers every move", () => {
  assert.equal(text(playRound(EMPTY_BOARD, 4, () => 0)), "O...X....");
});

test("the computer finishes its own line before it blocks", () => {
  const after = playRound(board("OO.X....."), 4, () => 0);
  assert.equal(text(after), "OOOXX....");
  assert.equal(outcomeOf(after), "lost");
});

test("the computer blocks a line of the player", () => {
  assert.equal(text(playRound(board("X.......O"), 1, () => 0)), "XXO.....O");
});

test("the winning move of the player ends the game", () => {
  const after = playRound(board("XX.OO...."), 2, () => 0);
  assert.equal(text(after), "XXXOO....");
  assert.equal(outcomeOf(after), "won");
  assert.equal(playRound(after, 8), after);
});

test("a full board without a line is a draw", () => {
  const after = playRound(board("XOXXOOOX."), 8);
  assert.equal(outcomeOf(after), "draw");
});

test("a taken field changes nothing", () => {
  const start = board("X...O....");
  assert.equal(playRound(start, 4), start);
});
