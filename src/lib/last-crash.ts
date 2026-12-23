import type { CrashLogFile, LastCrash } from "../types/crash-analysis";

export function crashLogChoices({ crash_report, game_log, same_session }: LastCrash): CrashLogFile[] {
  const report = crash_report?.content.trim() ? crash_report : null;
  const log = game_log?.content.trim() ? game_log : null;
  if (!report) return log ? [log] : [];

  const reportText = `--- CRASH REPORT ---\n${report.content}`;
  if (log && same_session) {
    return [{ ...report, content: `${reportText}\n\n--- GAME LOG ---\n${log.content}` }];
  }
  return [{ ...report, content: reportText }, ...(log ? [log] : [])];
}
