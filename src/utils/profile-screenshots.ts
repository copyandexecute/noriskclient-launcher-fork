import type { ProfileScreenshots, ScreenshotInfo, ScreenshotProfile } from "../types/profile";

export interface OwnedScreenshot extends ScreenshotInfo {
  profiles: ScreenshotProfile[];
}

export function withProfiles(folders: ProfileScreenshots[]): OwnedScreenshot[] {
  return folders.flatMap(({ profiles, screenshots }) => screenshots.map((screenshot) => ({ ...screenshot, profiles })));
}

export function screenshotProfiles(screenshots: OwnedScreenshot[]): ScreenshotProfile[] {
  const byId = new Map(screenshots.flatMap(({ profiles }) => profiles).map((profile) => [profile.id, profile]));
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}
