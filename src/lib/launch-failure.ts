export type LaunchFailureAction = "prompt-sign-in" | "retry-later" | "show-error";

export function launchFailureAction(error: unknown): LaunchFailureAction {
  const kind = error && typeof error === "object" ? (error as { kind?: unknown }).kind : undefined;
  if (kind === "NoCredentialsError") return "prompt-sign-in";
  if (kind === "AuthServiceUnavailable") return "retry-later";
  return "show-error";
}

export interface MissingPackFiles {
  files: string;
  reason: string;
}

export function missingPackFiles(eventMessage: string): MissingPackFiles | null {
  try {
    const { translatableKey, args } = JSON.parse(eventMessage);
    if (translatableKey !== "errors.pack_files_missing") return null;
    return { files: args[0], reason: args[1] };
  } catch {
    return null;
  }
}
