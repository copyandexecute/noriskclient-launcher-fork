const RELAYS =
  "alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|omicron|pi|rho|sigma|tau|upsilon|phi|chi|psi|omega";
const HOSTED_WORLD = new RegExp(`^[a-z0-9]+\\.(?:${RELAYS}|[a-z0-9-]+\\.(?:hw|edge))\\.norisk\\.space$`);
const AROUND_ADDRESSES = /[^a-z0-9.-]+/;
const DOTS_AT_THE_EDGES = /^\.+|\.+$/g;

export function findHostedWorld(text: string): string | null {
  for (const word of text.toLowerCase().split(AROUND_ADDRESSES)) {
    const address = word.replace(DOTS_AT_THE_EDGES, "");
    if (HOSTED_WORLD.test(address)) return address;
  }
  return null;
}

export function profilesForVersion<T extends { game_version: string }>(profiles: T[], version: string | null): T[] {
  const fits = (profile: T) => profile.game_version === version;
  return [...profiles.filter(fits), ...profiles.filter((profile) => !fits(profile))];
}
