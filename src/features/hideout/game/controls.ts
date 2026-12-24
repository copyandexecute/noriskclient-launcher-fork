import type { Intent } from "./movement";

const DIRECTIONS: Record<string, [x: number, z: number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
const RUN_KEYS = ["ShiftLeft", "ShiftRight"];
const SNEAK_KEY = "KeyC";
const STICK_REST = 0.22;
const STICK_RUN = 0.85;
const EIGHTH = Math.PI / 4;
const GAMEPAD_USE = 0;
const GAMEPAD_RUN = 1;
const GAMEPAD_MENU = 9;
const GAMEPAD_ARROWS = [12, 13, 14, 15];

export interface ControlActions {
  use(): void;
  chat(): void;
  back(): void;
  menu(): void;
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

export class Controls {
  readonly intent: Intent = { x: 0, z: 0, run: false, sneak: false };
  private readonly held = new Set<string>();
  private readonly actions: ControlActions;
  private readonly stick = { x: 0, z: 0 };
  private padButtons = 0;

  constructor(actions: ControlActions) {
    this.actions = actions;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.release);
  }

  moveStick(x: number, z: number): void {
    this.stick.x = x;
    this.stick.z = z;
  }

  readonly release = (): void => {
    this.held.clear();
    this.moveStick(0, 0);
  };

  read(): Intent {
    let x = 0;
    let z = 0;
    for (const key of this.held) {
      const direction = DIRECTIONS[key];
      if (direction) {
        x += direction[0];
        z += direction[1];
      }
    }
    const run = RUN_KEYS.some((key) => this.held.has(key));
    const pad = this.readGamepad();
    if (x || z) this.aim(Math.sign(x), Math.sign(z), run);
    else if (this.stick.x || this.stick.z) this.aim(this.stick.x, this.stick.z, false);
    else this.aim(pad.x, pad.z, pad.run);
    this.intent.sneak = this.held.has(SNEAK_KEY);
    return this.intent;
  }

  private aim(x: number, z: number, run: boolean): void {
    const force = Math.hypot(x, z);
    const angle = Math.round(Math.atan2(z, x) / EIGHTH) * EIGHTH;
    const moves = force > STICK_REST;
    this.intent.x = moves ? Math.round(Math.cos(angle) * 1e6) / 1e6 : 0;
    this.intent.z = moves ? Math.round(Math.sin(angle) * 1e6) / 1e6 : 0;
    this.intent.run = run || (force > STICK_RUN && (x !== Math.trunc(x) || z !== Math.trunc(z)));
  }

  private readonly pad = { x: 0, z: 0, run: false };

  private readGamepad(): { x: number; z: number; run: boolean } {
    const gamepad = navigator.getGamepads?.().find((candidate) => candidate?.connected);
    this.pad.x = this.pad.z = 0;
    if (!gamepad) return this.pad;
    const pressed = (button: number) => (gamepad.buttons[button]?.pressed ? 1 : 0);
    const [up, down, left, right] = GAMEPAD_ARROWS.map(pressed);
    this.pad.x = gamepad.axes[0] + right - left;
    this.pad.z = gamepad.axes[1] + down - up;
    this.pad.run = pressed(GAMEPAD_RUN) === 1;
    const buttons = pressed(GAMEPAD_USE) | (pressed(GAMEPAD_MENU) << 1);
    const fresh = buttons & ~this.padButtons;
    this.padButtons = buttons;
    if (fresh & 1) this.actions.use();
    if (fresh & 2) this.actions.menu();
    return this.pad;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === "Escape") {
      event.preventDefault();
      if (!event.repeat) this.actions.back();
      return;
    }
    if (isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code in DIRECTIONS || RUN_KEYS.includes(event.code) || event.code === SNEAK_KEY) {
      event.preventDefault();
      this.held.add(event.code);
      return;
    }
    if (event.repeat) return;
    const action = { KeyE: this.actions.use, Space: this.actions.use, Enter: this.actions.chat, KeyT: this.actions.chat }[event.code];
    if (!action) return;
    event.preventDefault();
    action();
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.held.delete(event.code);
  };

  dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.release);
  }
}
