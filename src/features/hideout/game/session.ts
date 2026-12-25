import { loadCatalog, LiveHideout } from "../connection";
import type { ClientMessage, FirstMessage, LivePlayer, ServerMessage, Vec3 } from "../protocol";
import { type HideoutAssets, loadHideoutAssets } from "../render/assets";
import type { HideoutWorld } from "../world";
import { getHideoutServer, helloAs } from "../../../services/hideout-service";
import { logError } from "../../../utils/logging-utils";
import { Cast } from "./cast";
import { Controls } from "./controls";
import { Label } from "./labels";
import { fromScreen, LOOK } from "./look";
import { type Body, createBody, putBody, shownHeight, STEP_SECONDS, stepBody } from "./movement";
import { Retry } from "./retry";
import { Scenery } from "./scenery";
import { type ScreenPoint, Stage } from "./stage";
import { type Phase, addToLog, nextId, readOn, readPages, resetGame, useHideoutGame } from "./store";
import { findUsable, type FurnitureKinds, pieceWithSeat, sameUsable, signPages, type Usable } from "./usable";

const LONGEST_FRAME = 0.1;
const SEND_EVERY = 50;
const LOOK_EVERY = 90;
const STAND_AGAIN = 600;
const FOLLOW_SPEED = 9;
const TURN_SPEED = 7;
const QUARTER_TURN = 90;
const PROMPT_BELOW = 0.9;

interface SessionView {
  canvas: HTMLCanvasElement;
  overlay: HTMLElement;
  prompt: HTMLElement;
  language: string;
}

interface SessionActions {
  chat(): void;
  back(): void;
  menu(): void;
  ready(): void;
}

const { setState } = useHideoutGame;

export class HideoutSession {
  readonly controls: Controls;
  private readonly view: SessionView;
  private readonly actions: SessionActions;
  private readonly stage: Stage;
  private readonly cast: Cast;
  private readonly retry = new Retry();
  private readonly body: Body = createBody(0, 0, 0, 0);
  private readonly previous = { x: 0, y: 0, z: 0 };
  private readonly shown = { x: 0, y: 0, z: 0 };
  private readonly eye = { x: 0, y: 0, z: 0 };
  private readonly sent = { x: 0, y: 0, z: 0, yaw: 0, at: 0 };
  private readonly point: ScreenPoint = { x: 0, y: 0 };
  private readonly promptLabel: Label;
  private readonly resizing: ResizeObserver;
  private scenery: Scenery | null = null;
  private assets: HideoutAssets | null = null;
  private kinds: FurnitureKinds = new Map();
  private live: LiveHideout | null = null;
  private own: number | null = null;
  private destination: string | null;
  private sitting = false;
  private sneaking = false;
  private usable: Usable | null = null;
  private left = false;
  private leftOver = 0;
  private lastFrame = 0;
  private lookedAt = 0;
  private stoodAt = 0;
  private yaw = LOOK.yaw;
  private shownYaw = LOOK.yaw;
  private arrived = false;
  private resized = true;
  private frame = 0;
  private retryTimer = 0;

  constructor(view: SessionView, hideout: string | null, actions: SessionActions) {
    this.view = view;
    this.actions = actions;
    this.destination = hideout;
    this.stage = new Stage(view.canvas);
    this.cast = new Cast(this.stage, view.overlay);
    this.promptLabel = new Label(view.prompt);
    this.controls = new Controls({ ...actions, use: this.use, turn: this.turn });
    this.resizing = new ResizeObserver(this.onResize);
    this.resizing.observe(view.overlay);
    document.addEventListener("visibilitychange", this.onVisibility);
    resetGame();
    this.onResize();
    void this.connect();
  }

  send(message: ClientMessage): void {
    this.live?.send(message);
  }

  visit(hideout: string | null): void {
    this.destination = hideout;
    this.send({ type: "visit", hideout });
  }

  readonly turn = (quarters: number): void => {
    this.yaw += quarters * QUARTER_TURN;
  };

  readonly tryAgain = (): void => {
    this.retry.reset();
    void this.connect();
  };

  readonly use = (): void => {
    if (useHideoutGame.getState().reading) return readOn();
    if (this.sitting) return this.stand();
    const target = this.usable;
    if (!target) return;
    if (target.kind === "sign") return readPages(signPages(target.sign));
    if ("cell" in target) return this.send({ type: "touch", at: target.cell });
    this.send({ type: "use", key: target.key });
  };

  dispose(): void {
    this.left = true;
    window.clearTimeout(this.retryTimer);
    cancelAnimationFrame(this.frame);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.resizing.disconnect();
    this.live?.close();
    this.controls.dispose();
    this.cast.dispose();
    this.scenery?.dispose();
    this.stage.dispose();
    resetGame();
  }

  private async connect(): Promise<void> {
    window.clearTimeout(this.retryTimer);
    this.live?.close();
    if (useHideoutGame.getState().phase !== "reconnecting") setState({ phase: "loading", reason: "" });
    try {
      await this.prepare();
      const [server, hello] = await Promise.all([getHideoutServer(), helloAs(this.view.language, this.destination)]);
      if (!this.left) this.open(server, hello);
    } catch (error) {
      logError(`[Hideout] could not connect: ${error instanceof Error ? error.message : JSON.stringify(error)}`);
      this.onLost();
    }
  }

  private async prepare(): Promise<void> {
    if (this.assets) return;
    const [assets, catalog] = await Promise.all([loadHideoutAssets(), loadCatalog()]);
    this.assets = assets;
    this.kinds = new Map(catalog.furniture.map((kind) => [kind.id, kind]));
  }

  private open(server: string, hello: FirstMessage): void {
    this.live = new LiveHideout(server, hello, {
      onWorld: (world) => this.onWorld(world),
      onMessage: (message) => this.onMessage(message),
      onClose: () => this.onLost(),
    });
  }

  private onLost(): void {
    if (this.left || useHideoutGame.getState().phase === "refused") return;
    if (!this.scenery) return this.end("failed");
    const wait = this.retry.lost(performance.now());
    if (wait === null) return this.end("lost");
    setState({ phase: "reconnecting" });
    this.retryTimer = window.setTimeout(() => void this.connect(), wait);
  }

  private onWorld(world: HideoutWorld): void {
    this.cast.clear();
    this.scenery?.dispose();
    this.scenery = new Scenery(world, this.assets!, this.stage.scene, this.stage.background);
    this.setUsable(null);
    this.putAt(world.spawn.at, world.spawn.yaw);
    setState({ phase: "loading", base: world.name, reading: null, people: [] });
  }

  private onMessage(message: ServerMessage): void {
    const now = performance.now();
    const { scenery } = this;
    switch (message.type) {
      case "entered":
        return this.onEntered(message.you, message.players, now);
      case "joined":
        this.cast.join(message.player, now);
        return this.addPerson(message.player);
      case "left":
        this.cast.leave(message.entity);
        return setState(({ people }) => ({ people: people.filter(({ entity }) => entity !== message.entity) }));
      case "moved":
        return message.players.forEach(([entity, x, y, z, yaw]) => this.cast.moved(entity, x, y, z, yaw, now));
      case "pose":
        return this.onPose(message.entity, message.sitting, message.sneaking, message.at, now);
      case "place":
        return this.putAt(message.at, message.yaw);
      case "blocks":
        message.blocks.forEach(([x, y, z, block]) => scenery?.world.set(x, y, z, block));
        return scenery?.blocksChanged(message.blocks.map(([x, y, z]): Vec3 => [x, y, z]));
      case "furniture":
        scenery?.world.furniture.set(message.piece.key, message.piece);
        return scenery?.furnitureChanged();
      case "furniture_gone":
        scenery?.world.furniture.delete(message.key);
        return scenery?.furnitureChanged();
      case "sign":
        scenery?.world.setSign(message.sign);
        return scenery?.signsChanged();
      case "chat":
        this.cast.say(message.entity, message.text, now);
        return addToLog({ name: message.name, role: message.role, text: message.text });
      case "info":
        return addToLog({ name: null, role: null, text: message.text });
      case "hint":
        return setState({ hint: { id: nextId(), text: message.text } });
      case "time":
        return scenery?.setTime(message.time);
      case "refused":
        return this.end("refused", message.text);
    }
  }

  private onEntered(you: number | null, players: LivePlayer[], now: number): void {
    this.own = you;
    this.cast.enter(players, you, now);
    const me = players.find(({ entity }) => entity === you);
    if (me) this.putAt(me.at, me.yaw);
    this.setSitting(me?.sitting ?? false);
    this.destination = me?.role === "owner" ? null : (this.scenery?.world.id ?? null);
    this.retry.connected(now);
    const people = players.map(({ entity, id, name, role }) => ({ entity, id, name, role }));
    setState({ role: me?.role ?? null, people });
    const { scenery } = this;
    void scenery?.ready.then(() => {
      if (!this.left && scenery === this.scenery) this.arrive();
    });
  }

  private arrive(): void {
    setState(({ arrivals }) => ({ phase: "playing", reason: "", arrivals: arrivals + 1 }));
    this.arrived = true;
    this.schedule();
  }

  private onPose(entity: number, sitting: boolean, sneaking: boolean, seat: Vec3 | undefined, now: number): void {
    this.cast.setPose(entity, sitting, sneaking);
    if (seat) this.cast.sit(entity, seat, now);
    if (entity !== this.own) return;
    if (seat) this.putAt(seat, this.seatYaw(seat));
    this.setSitting(sitting);
  }

  private seatYaw(seat: Vec3): number {
    const piece = this.scenery && pieceWithSeat(this.scenery.world, this.kinds, seat);
    return piece ? QUARTER_TURN * piece.turn : this.body.yaw;
  }

  private addPerson({ entity, id, name, role }: LivePlayer): void {
    setState(({ people }) => ({
      people: [...people.filter((person) => person.entity !== entity), { entity, id, name, role }],
    }));
  }

  private putAt([x, y, z]: Vec3, yaw: number): void {
    const far = Math.hypot(x - this.body.x, y - this.body.y, z - this.body.z) > 4;
    putBody(this.body, x, y, z, yaw);
    Object.assign(this.previous, { x, y, z });
    Object.assign(this.sent, { x, y, z });
    if (far) Object.assign(this.eye, { x, y, z });
    this.leftOver = 0;
    this.resized = true;
  }

  private setSitting(sitting: boolean): void {
    this.sitting = sitting;
    this.setUsable(null);
    setState({ prompt: sitting ? "stand" : null });
  }

  private stand(): void {
    const now = performance.now();
    if (now - this.stoodAt < STAND_AGAIN) return;
    this.stoodAt = now;
    this.send({ type: "stand" });
  }

  private readonly onResize = (): void => {
    this.stage.resize(this.view.overlay.clientWidth, this.view.overlay.clientHeight);
    this.resized = true;
  };

  private readonly onVisibility = (): void => {
    if (document.hidden) cancelAnimationFrame(this.frame);
    else this.schedule();
  };

  private schedule(): void {
    cancelAnimationFrame(this.frame);
    this.lastFrame = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (): void => {
    this.frame = requestAnimationFrame(this.tick);
    const now = performance.now();
    const seconds = Math.min(LONGEST_FRAME, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    const { scenery } = this;
    if (!scenery) return;
    const walking = this.move(scenery.world, seconds);
    this.report(now);
    this.cast.putOwn(this.shown.x, this.shown.y, this.shown.z, this.body.yaw);
    const watching = this.follow(seconds);
    const sceneChanged = scenery.update(this.body.x, this.body.y, this.body.z, this.yaw, seconds);
    const castChanged = this.cast.update(scenery, now, seconds, walking);
    if (now - this.lookedAt > LOOK_EVERY) this.lookAround(now, scenery.world);
    if (castChanged || sceneChanged || watching || this.resized) this.stage.render(now);
    this.resized = false;
    if (this.arrived && !scenery.isOpening) this.reportReady();
    this.cast.placeTags(now, scenery);
    this.placePrompt();
  };

  private end(phase: Phase, reason = ""): void {
    setState({ phase, reason });
    this.reportReady();
  }

  private reportReady(): void {
    this.arrived = false;
    this.actions.ready();
  }

  private move(world: HideoutWorld, seconds: number): boolean {
    const { body, previous, shown } = this;
    const { x, y, z } = shown;
    const intent = this.controls.read();
    Object.assign(intent, fromScreen(intent.x, intent.z, this.yaw));
    if (this.sitting) {
      if (intent.x || intent.z) this.stand();
      shown.x = body.x;
      shown.y = body.y;
      shown.z = body.z;
    } else {
      if (intent.sneak !== this.sneaking) this.setSneaking(intent.sneak);
      if (intent.x || intent.z) this.stopReading();
      this.leftOver += seconds;
      while (this.leftOver >= STEP_SECONDS) {
        this.leftOver -= STEP_SECONDS;
        previous.x = body.x;
        previous.y = shownHeight(body);
        previous.z = body.z;
        stepBody(world, body, intent);
      }
      const part = this.leftOver / STEP_SECONDS;
      shown.x = previous.x + (body.x - previous.x) * part;
      shown.y = previous.y + (shownHeight(body) - previous.y) * part;
      shown.z = previous.z + (body.z - previous.z) * part;
    }
    return shown.x !== x || shown.y !== y || shown.z !== z;
  }

  private stopReading(): void {
    if (useHideoutGame.getState().reading) setState({ reading: null });
  }

  private setSneaking(sneaking: boolean): void {
    this.sneaking = sneaking;
    this.send({ type: "sneak", sneaking });
    if (this.own !== null) this.cast.setPose(this.own, false, sneaking);
  }

  private report(now: number): void {
    const { body, sent } = this;
    if (now - sent.at < SEND_EVERY) return;
    if (body.x === sent.x && body.y === sent.y && body.z === sent.z && body.yaw === sent.yaw) return;
    Object.assign(sent, { x: body.x, y: body.y, z: body.z, yaw: body.yaw, at: now });
    const round = (value: number) => Math.round(value * 1000) / 1000;
    this.send({ type: "move", at: [round(body.x), round(body.y), round(body.z)], yaw: Math.round(body.yaw) });
  }

  private follow(seconds: number): boolean {
    const { eye, shown } = this;
    const pull = 1 - Math.exp(-FOLLOW_SPEED * seconds);
    const [dx, dy, dz] = [shown.x - eye.x, shown.y - eye.y, shown.z - eye.z];
    const resting = Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 0.002;
    eye.x += resting ? dx : dx * pull;
    eye.y += resting ? dy : dy * pull * 0.6;
    eye.z += resting ? dz : dz * pull;
    const turning = this.shownYaw !== this.yaw;
    if (turning) this.shownYaw += (this.yaw - this.shownYaw) * Math.min(1, TURN_SPEED * seconds);
    if (Math.abs(this.yaw - this.shownYaw) < 0.05) this.shownYaw = this.yaw;
    this.stage.lookAt(eye.x, eye.y + LOOK.eye, eye.z, this.shownYaw);
    return turning || dx !== 0 || dy !== 0 || dz !== 0;
  }

  private lookAround(now: number, world: HideoutWorld): void {
    this.lookedAt = now;
    if (!this.sitting) this.setUsable(findUsable(world, this.kinds, this.body));
  }

  private setUsable(usable: Usable | null): void {
    if (sameUsable(usable, this.usable)) return;
    this.usable = usable;
    setState({ prompt: usable?.kind ?? null });
  }

  private placePrompt(): void {
    const { shown } = this;
    this.stage.toScreen(shown.x, shown.y - PROMPT_BELOW, shown.z, this.point);
    this.promptLabel.place(this.point.x, this.point.y);
  }
}
