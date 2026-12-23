import { test } from "node:test";
import assert from "node:assert/strict";
import { crashLogChoices } from "../../src/lib/last-crash.ts";
import type { CrashLogFile, LastCrash } from "../../src/types/crash-analysis.ts";

const file = (name: string, content: string): CrashLogFile => ({ name, content, modified: "2026-12-23T05:00:00Z" });
const report = file("crash-2026-12-23_05.00.00-client.txt", "the report");
const log = file("latest.log", "the log");
const lastCrash = (crash: Partial<LastCrash>) =>
  crashLogChoices({ crash_report: null, game_log: null, same_session: false, ...crash } as LastCrash);

test("analyzes the crash report together with the log of the same game", () => {
  const [choice, ...others] = lastCrash({ crash_report: report, game_log: log, same_session: true });
  assert.equal(choice.name, report.name);
  assert.equal(choice.content, "--- CRASH REPORT ---\nthe report\n\n--- GAME LOG ---\nthe log");
  assert.deepEqual(others, []);
});

test("offers an older crash report first and the newer log next to it", () => {
  const choices = lastCrash({ crash_report: report, game_log: log });
  assert.deepEqual(choices.map((choice) => choice.name), [report.name, "latest.log"]);
  assert.ok(!choices[0].content.includes("the log"));
});

test("falls back to the log without a crash report", () => {
  assert.deepEqual(lastCrash({ game_log: log }), [log]);
  assert.deepEqual(lastCrash({ crash_report: file("crash-1.txt", " \n"), game_log: log }), [log]);
});

test("offers nothing without files", () => {
  assert.deepEqual(lastCrash({}), []);
});
