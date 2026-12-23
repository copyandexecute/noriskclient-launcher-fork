const SPLASH_TEXTS = [
  "No risk, no fun!",
  "Also try Vanilla!",
  "Now with splash texts!",
  "Never dig straight down!",
  "Creeper? Aw man!",
  "Emotes included!",
  "Capes for everyone!",
  "One more block!",
  "Don't feed the creepers!",
  "100% blocky!",
  "Hydrate, then mine!",
  "Diamonds at Y -59!",
  "Punch a tree first!",
  "Bring a water bucket!",
  "Sleep is for villagers!",
  "GG!",
];

export function randomSplashText(): string {
  return SPLASH_TEXTS[Math.floor(Math.random() * SPLASH_TEXTS.length)];
}
