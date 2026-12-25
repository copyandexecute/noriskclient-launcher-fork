import type { ScreenPoint } from "./stage";

const READING_TIME = 2600;
const TIME_PER_LETTER = 55;
const LONGEST_TIME = 9000;
const GAP = 3;
const LIFT_SPEED = 0.3;

export class Label {
  readonly element: HTMLElement;
  private x = Number.NaN;
  private y = Number.NaN;
  isShown = true;

  constructor(element: HTMLElement) {
    this.element = element;
  }

  show(shown: boolean): void {
    if (shown === this.isShown) return;
    this.isShown = shown;
    this.element.style.visibility = shown ? "visible" : "hidden";
  }

  place(pointX: number, pointY: number): void {
    const [x, y] = [Math.round(pointX), Math.round(pointY)];
    if (x === this.x && y === this.y) return;
    this.x = x;
    this.y = y;
    this.element.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }

  remove(): void {
    this.element.remove();
  }
}

function child(parent: HTMLElement, tag: "div" | "span", className: string): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  parent.append(element);
  return element;
}

export class NameTag extends Label {
  readonly anchor: ScreenPoint = { x: 0, y: 0 };
  width = 0;
  height = 0;
  lift = 0;
  private readonly bubble: HTMLElement;
  private quietAt = 0;

  constructor(parent: HTMLElement, name: string, own: boolean) {
    super(child(parent, "div", "hideout-tag"));
    this.bubble = child(this.element, "span", "hideout-bubble");
    this.bubble.hidden = true;
    if (!own) child(this.element, "span", "hideout-name").textContent = name;
    this.measure();
  }

  say(text: string, now: number): void {
    this.bubble.textContent = text;
    this.bubble.hidden = false;
    this.bubble.getAnimations().forEach((animation) => animation.cancel());
    this.bubble.animate([{ transform: "scale(0.6)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], { duration: 160, easing: "ease-out" });
    this.quietAt = now + Math.min(LONGEST_TIME, READING_TIME + text.length * TIME_PER_LETTER);
    this.measure();
  }

  update(now: number): void {
    if (this.bubble.hidden || now <= this.quietAt) return;
    this.bubble.hidden = true;
    this.measure();
  }

  private measure(): void {
    this.width = this.height = 0;
    for (const part of Array.from(this.element.children) as HTMLElement[]) {
      this.width = Math.max(this.width, part.offsetWidth);
      this.height += part.offsetHeight;
    }
  }
}

function collides(tag: NameTag, bottom: number, other: NameTag, otherBottom: number): boolean {
  return (
    Math.abs(tag.anchor.x - other.anchor.x) < (tag.width + other.width) / 2 + GAP &&
    bottom > otherBottom - other.height - GAP &&
    otherBottom > bottom - tag.height - GAP
  );
}

export function layOut(tags: NameTag[]): void {
  tags.sort((a, b) => b.anchor.y - a.anchor.y);
  for (let at = 0; at < tags.length; at++) {
    const tag = tags[at];
    let bottom = tag.anchor.y;
    for (let tries = 0; tries < at && tag.height > 0; tries++) {
      const other = tags.find((placed, index) => index < at && placed.height > 0 && collides(tag, bottom, placed, placed.anchor.y - placed.lift));
      if (!other) break;
      bottom = other.anchor.y - other.lift - other.height - GAP - 1;
    }
    const lift = tag.anchor.y - bottom;
    tag.lift = Math.abs(lift - tag.lift) < 1 ? lift : tag.lift + (lift - tag.lift) * LIFT_SPEED;
    tag.place(tag.anchor.x, tag.anchor.y - tag.lift);
  }
}
