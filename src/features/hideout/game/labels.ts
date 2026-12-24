import type { ScreenPoint } from "./stage";

const READING_TIME = 2600;
const TIME_PER_LETTER = 55;
const LONGEST_TIME = 9000;

export class Label {
  readonly element: HTMLElement;
  private x = Number.NaN;
  private y = Number.NaN;
  private shown = true;

  constructor(element: HTMLElement) {
    this.element = element;
  }

  place(point: ScreenPoint, shown: boolean): void {
    if (shown !== this.shown) {
      this.shown = shown;
      this.element.style.visibility = shown ? "visible" : "hidden";
    }
    const [x, y] = [Math.round(point.x), Math.round(point.y)];
    if (!shown || (x === this.x && y === this.y)) return;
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
  private readonly bubble: HTMLElement;
  private quietAt = 0;

  constructor(parent: HTMLElement, name: string, own: boolean) {
    super(child(parent, "div", "hideout-tag"));
    this.bubble = child(this.element, "span", "hideout-bubble");
    this.bubble.hidden = true;
    if (!own) child(this.element, "span", "hideout-name").textContent = name;
  }

  say(text: string, now: number): void {
    this.bubble.textContent = text;
    this.bubble.hidden = false;
    this.bubble.getAnimations().forEach((animation) => animation.cancel());
    this.bubble.animate([{ transform: "scale(0.4)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }], 180);
    this.quietAt = now + Math.min(LONGEST_TIME, READING_TIME + text.length * TIME_PER_LETTER);
  }

  update(now: number): void {
    if (!this.bubble.hidden && now > this.quietAt) this.bubble.hidden = true;
  }
}
