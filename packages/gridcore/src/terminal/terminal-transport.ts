// Raw-stream WebSocket transport for the unified PTY (Sprint 2 T3).
//
// Frozen protocol (plan T3):
//   client -> server: {type:"input",data} (raw, incl. \r and escape keys),
//                     {type:"resize",cols,rows}, {type:"stop"}, {type:"restart"}
//   server -> client: {type:"ready",sessionId,resumed,replayed,cols,rows},
//                     {type:"output",data}, {type:"error",message}
// The session id is supplied by the host for reconnect; the transport never
// invents storage. RuntimeBridge.connectWebSocket is left alone.

export type TerminalConnectionState =
  | "closed"
  | "connecting"
  | "ready"
  | "stopped"
  | "error";

export interface TerminalReadyMessage {
  type: "ready";
  sessionId?: string;
  resumed?: boolean;
  replayed?: boolean;
  cols?: number;
  rows?: number;
  basicAvailable?: boolean;
  runtime?: string;
  [key: string]: unknown;
}

export interface TerminalOutputMessage {
  type: "output";
  data?: string;
  [key: string]: unknown;
}

export interface TerminalErrorMessage {
  type: "error";
  message?: string;
  [key: string]: unknown;
}

export type TerminalServerMessage =
  | TerminalReadyMessage
  | TerminalOutputMessage
  | TerminalErrorMessage
  | { type: string; [key: string]: unknown };

export interface TerminalTransportHandlers {
  onOutput?: (data: string) => void;
  onReady?: (message: TerminalReadyMessage) => void;
  onError?: (message: string) => void;
  onStateChange?: (state: TerminalConnectionState) => void;
}

export interface TerminalReconnectOptions {
  /** Maximum automatic reconnect attempts after an unexpected close (default 5). */
  maxAttempts?: number;
  /** Base delay in ms; grows linearly per attempt (default 1000). */
  baseDelayMs?: number;
}

const DEFAULT_RECONNECT_ATTEMPTS = 5;
const DEFAULT_RECONNECT_BASE_MS = 1000;

/** Minimal structural WebSocket surface (satisfied by the browser WebSocket). */
export interface TerminalSocketLike {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code?: number; reason?: string }) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

export type TerminalSocketFactory = (url: string) => TerminalSocketLike;

/**
 * Default transport geometry, mirrored from the surface (decision D3):
 * {@link DEFAULT_TERMINAL_COLS}/{@link DEFAULT_TERMINAL_ROWS}. Kept as
 * literals here so the transport module stays dependency-free of the
 * surface module's heavier import graph; `terminal-surface.test.ts` pins
 * the two to the same numbers.
 */
export const TRANSPORT_DEFAULT_COLS = 48;
export const TRANSPORT_DEFAULT_ROWS = 27;

export interface TerminalTransportOptions {
  url: string;
  sessionId?: string;
  cols?: number;
  rows?: number;
  socketFactory?: TerminalSocketFactory;
  handlers?: TerminalTransportHandlers;
  /**
   * Bounded automatic reconnect after an unexpected transport close
   * (Sprint B0 disconnect recovery): re-attaches with the same session id.
   * Omit or pass `false` to disable. Default: 5 attempts, 1s base delay.
   */
  reconnect?: TerminalReconnectOptions | false;
}

function defaultSocketFactory(url: string): TerminalSocketLike {
  const ctor = (globalThis as { WebSocket?: unknown }).WebSocket as
    | (new (u: string) => TerminalSocketLike)
    | undefined;
  if (!ctor) throw new Error("WebSocket is not available in this environment");
  return new ctor(url);
}

export class TerminalTransport {
  private socket: TerminalSocketLike | null = null;
  private state: TerminalConnectionState = "closed";
  private handlers: TerminalTransportHandlers;
  private socketFactory: TerminalSocketFactory;
  private url: string;
  private sessionId: string | undefined;
  private cols: number;
  private rows: number;
  private stopped = false;
  private reconnectMaxAttempts: number;
  private reconnectBaseDelayMs: number;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  constructor(options: TerminalTransportOptions) {
    this.url = options.url;
    this.sessionId = options.sessionId;
    this.cols = options.cols ?? TRANSPORT_DEFAULT_COLS;
    this.rows = options.rows ?? TRANSPORT_DEFAULT_ROWS;
    this.socketFactory = options.socketFactory ?? defaultSocketFactory;
    this.handlers = options.handlers ?? {};
    const reconnect = options.reconnect;
    this.reconnectMaxAttempts =
      reconnect === false ? 0 : (reconnect?.maxAttempts ?? DEFAULT_RECONNECT_ATTEMPTS);
    this.reconnectBaseDelayMs =
      reconnect === false ? DEFAULT_RECONNECT_BASE_MS : (reconnect?.baseDelayMs ?? DEFAULT_RECONNECT_BASE_MS);
  }

  getState(): TerminalConnectionState { return this.state; }
  setHandlers(handlers: TerminalTransportHandlers): void { this.handlers = handlers; }
  getSessionId(): string | undefined { return this.sessionId; }

  private connectUrl(): string {
    if (!this.sessionId) return this.url;
    const hashAt = this.url.indexOf("#");
    const base = hashAt >= 0 ? this.url.slice(0, hashAt) : this.url;
    const fragment = hashAt >= 0 ? this.url.slice(hashAt) : "";
    const qAt = base.indexOf("?");
    const path = qAt >= 0 ? base.slice(0, qAt) : base;
    const query = qAt >= 0 ? base.slice(qAt + 1) : "";
    const kept = query.split("&").filter((p) => p && !p.startsWith("session=") && !p.startsWith("cols=") && !p.startsWith("rows="));
    kept.push(`session=${encodeURIComponent(this.sessionId)}`, `cols=${this.cols}`, `rows=${this.rows}`);
    return `${path}?${kept.join("&")}${fragment}`;
  }

  private setState(state: TerminalConnectionState): void {
    this.state = state;
    this.handlers.onStateChange?.(state);
  }

  connect(): void {
    if (this.socket && this.state !== "closed" && this.state !== "error" && this.state !== "stopped") return;
    this.stopped = false;
    this.disposed = false;
    this.clearReconnectTimer();
    this.setState("connecting");
    const socket = this.socketFactory(this.connectUrl());
    this.socket = socket;
    socket.onopen = () => {};
    socket.onmessage = (event) => this.handleMessage(event.data);
    socket.onclose = () => {
      this.socket = null;
      if (this.stopped) this.setState("stopped");
      else if (this.state !== "error") this.setState("closed");
      this.scheduleReconnect();
    };
    socket.onerror = () => {
      this.setState("error");
      this.handlers.onError?.("Terminal connection error");
    };
  }

  /**
   * Bounded automatic recovery (B0): after an unexpected close, retry with
   * the same session id a bounded number of times. A `ready` message resets
   * the budget. Intentional close (stop/disconnect) never retries.
   */
  private scheduleReconnect(): void {
    if (this.disposed || this.stopped || this.reconnectMaxAttempts <= 0) return;
    if (this.reconnectAttempts >= this.reconnectMaxAttempts) return;
    this.reconnectAttempts += 1;
    const delay = this.reconnectBaseDelayMs * this.reconnectAttempts;
    this.clearReconnectTimer();
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.disposed || this.stopped) return;
      this.connect();
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private handleMessage(raw: unknown): void {
    let message: TerminalServerMessage;
    try { message = JSON.parse(String(raw)) as TerminalServerMessage; }
    catch { this.handlers.onError?.("Invalid terminal message"); return; }
    if (message.type === "ready") {
      const ready = message as TerminalReadyMessage;
      if (typeof ready.sessionId === "string" && ready.sessionId) this.sessionId = ready.sessionId;
      if (typeof ready.cols === "number") this.cols = ready.cols;
      if (typeof ready.rows === "number") this.rows = ready.rows;
      this.reconnectAttempts = 0;
      this.setState("ready");
      this.handlers.onReady?.(ready);
    } else if (message.type === "output") {
      const data = (message as TerminalOutputMessage).data;
      if (typeof data === "string") this.handlers.onOutput?.(data);
    } else if (message.type === "error") {
      const text = (message as TerminalErrorMessage).message ?? "Terminal error";
      this.handlers.onError?.(String(text));
    }
  }

  private send(payload: Record<string, unknown>): boolean {
    if (!this.socket || this.state !== "ready") return false;
    this.socket.send(JSON.stringify(payload));
    return true;
  }

  input(data: string): boolean {
    if (!data) return false;
    return this.send({ type: "input", data });
  }

  resize(cols: number, rows: number): boolean {
    this.cols = cols;
    this.rows = rows;
    return this.send({ type: "resize", cols, rows });
  }

  stop(): void {
    this.disposed = true;
    this.clearReconnectTimer();
    if (this.socket && this.state === "ready") this.socket.send(JSON.stringify({ type: "stop" }));
    this.stopped = true;
    this.socket?.close(1000, "Terminal stopped");
    this.socket = null;
    this.setState("stopped");
  }

  restart(): boolean { return this.send({ type: "restart" }); }

  disconnect(): void {
    this.disposed = true;
    this.clearReconnectTimer();
    this.socket?.close(1000, "Terminal transport closed");
    this.socket = null;
    if (this.state === "ready" || this.state === "connecting") this.setState("closed");
  }

  reconnect(): void { this.disconnect(); this.connect(); }
}
