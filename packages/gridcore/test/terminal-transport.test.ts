import { describe, expect, it, vi } from "vitest";
import {
  TerminalTransport,
  type TerminalSocketLike,
} from "../src/terminal/terminal-transport";

class FakeSocket implements TerminalSocketLike {
  sent: string[] = [];
  closed = false;
  onopen: TerminalSocketLike["onopen"] = null;
  onmessage: TerminalSocketLike["onmessage"] = null;
  onclose: TerminalSocketLike["onclose"] = null;
  onerror: TerminalSocketLike["onerror"] = null;
  constructor(public url: string) {}
  send(data: string) { this.sent.push(data); }
  close() { this.closed = true; this.onclose?.({ code: 1000 }); }
  open() { this.onopen?.({}); }
  emit(payload: unknown) { this.onmessage?.({ data: JSON.stringify(payload) }); }
  fail() { this.onerror?.({}); }
}

function makeTransport(sessionId = "session-host-0001") {
  const sockets: FakeSocket[] = [];
  const outputs: string[] = [];
  const states: string[] = [];
  const transport = new TerminalTransport({
    url: "ws://127.0.0.1:8484/api/terminal/runtime/ws",
    sessionId,
    cols: 48,
    rows: 27,
    socketFactory: (url) => { const s = new FakeSocket(url); sockets.push(s); return s; },
    handlers: {
      onOutput: (data) => outputs.push(data),
      onStateChange: (state) => states.push(state),
      onError: vi.fn(),
    },
  });
  return { transport, sockets, outputs, states };
}

describe("TerminalTransport", () => {
  it("connects with the host session id in the URL", () => {
    const { transport, sockets } = makeTransport();
    transport.connect();
    expect(sockets[0].url).toContain("session=session-host-0001");
    expect(sockets[0].url).toContain("cols=48");
    expect(transport.getState()).toBe("connecting");
  });

  it("ready -> state ready, output forwarded, input sends raw bytes", () => {
    const { transport, sockets, outputs, states } = makeTransport();
    transport.connect();
    const socket = sockets[0];
    socket.emit({ type: "ready", sessionId: "session-host-0001", resumed: false, replayed: false, cols: 48, rows: 27 });
    expect(transport.getState()).toBe("ready");
    expect(states).toContain("ready");
    socket.emit({ type: "output", data: "hello" });
    expect(outputs).toEqual(["hello"]);
    expect(transport.input("basic\r")).toBe(true);
    expect(JSON.parse(socket.sent[socket.sent.length - 1])).toEqual({ type: "input", data: "basic\r" });
  });

  it("resize sends the frozen message", () => {
    const { transport, sockets } = makeTransport();
    transport.connect();
    sockets[0].emit({ type: "ready", sessionId: "session-host-0001", cols: 48, rows: 27 });
    expect(transport.resize(80, 24)).toBe(true);
    expect(JSON.parse(sockets[0].sent[sockets[0].sent.length - 1])).toEqual({ type: "resize", cols: 80, rows: 24 });
  });

  it("reconnect reuses the session id; stop sends stop and closes", () => {
    const { transport, sockets } = makeTransport();
    transport.connect();
    sockets[0].emit({ type: "ready", sessionId: "session-host-0001", cols: 48, rows: 27 });
    transport.reconnect();
    expect(sockets[1].url).toContain("session=session-host-0001");
    sockets[1].emit({ type: "ready", sessionId: "session-host-0001", cols: 48, rows: 27 });
    transport.stop();
    expect(JSON.parse(sockets[1].sent[sockets[1].sent.length - 1])).toEqual({ type: "stop" });
    expect(transport.getState()).toBe("stopped");
  });

  it("restart message is correct; errors surface via handler", () => {
    const onError = vi.fn();
    const sockets: FakeSocket[] = [];
    const transport = new TerminalTransport({
      url: "ws://localhost/ws", sessionId: "session-host-0001",
      socketFactory: (url) => { const s = new FakeSocket(url); sockets.push(s); return s; },
      handlers: { onError },
    });
    transport.connect();
    sockets[0].emit({ type: "ready", sessionId: "session-host-0001", cols: 48, rows: 27 });
    expect(transport.restart()).toBe(true);
    expect(JSON.parse(sockets[0].sent[sockets[0].sent.length - 1])).toEqual({ type: "restart" });
    sockets[0].emit({ type: "error", message: "boom" });
    expect(onError).toHaveBeenCalledWith("boom");
  });

  it("socket error surfaces, blocks input, and reconnect resumes the session", () => {
    const onError = vi.fn();
    const sockets: FakeSocket[] = [];
    const states: string[] = [];
    const transport = new TerminalTransport({
      url: "ws://localhost/ws", sessionId: "session-host-0001",
      socketFactory: (url) => { const s = new FakeSocket(url); sockets.push(s); return s; },
      handlers: { onError, onStateChange: (s) => states.push(s) },
    });
    transport.connect();
    sockets[0].emit({ type: "ready", sessionId: "session-host-0001", cols: 48, rows: 27 });
    sockets[0].fail();
    expect(transport.getState()).toBe("error");
    expect(onError).toHaveBeenCalledWith("Terminal connection error");
    expect(transport.input("x")).toBe(false);
    transport.reconnect();
    expect(sockets[1].url).toContain("session=session-host-0001");
    sockets[1].emit({ type: "ready", sessionId: "session-host-0001", resumed: true, replayed: true, cols: 48, rows: 27 });
    expect(transport.getState()).toBe("ready");
    expect(transport.input("basic\\r")).toBe(true);
    expect(states).toEqual(["connecting", "ready", "error", "connecting", "ready"]);
  });

  it("malformed server message reports an error without dropping the session", () => {
    const onError = vi.fn();
    const sockets: FakeSocket[] = [];
    const transport = new TerminalTransport({
      url: "ws://localhost/ws", sessionId: "session-host-0001",
      socketFactory: (url) => { const s = new FakeSocket(url); sockets.push(s); return s; },
      handlers: { onError },
    });
    transport.connect();
    sockets[0].emit({ type: "ready", sessionId: "session-host-0001", cols: 48, rows: 27 });
    sockets[0].onmessage?.({ data: "not json" });
    expect(onError).toHaveBeenCalledWith("Invalid terminal message");
    expect(transport.getState()).toBe("ready");
    expect(transport.input("x")).toBe(true);
  });

  it("B0: unexpected close auto-reconnects with the same session id and resumes", async () => {
    const sockets: FakeSocket[] = [];
    const states: string[] = [];
    const transport = new TerminalTransport({
      url: "ws://localhost/ws", sessionId: "session-host-0001", cols: 48, rows: 27,
      socketFactory: (url) => { const s = new FakeSocket(url); sockets.push(s); return s; },
      handlers: { onStateChange: (s) => states.push(s) },
      reconnect: { maxAttempts: 3, baseDelayMs: 1 },
    });
    transport.connect();
    sockets[0].emit({ type: "ready", sessionId: "session-host-0001", cols: 48, rows: 27 });
    expect(transport.getState()).toBe("ready");
    // Transport drops without an intentional close: bounded auto-recovery.
    sockets[0].onclose?.({ code: 1006 });
    expect(transport.getState()).toBe("closed");
    await new Promise((resolve) => setTimeout(resolve, 15));
    expect(sockets).toHaveLength(2);
    expect(sockets[1].url).toContain("session=session-host-0001");
    sockets[1].emit({ type: "ready", sessionId: "session-host-0001", resumed: true, replayed: true, cols: 48, rows: 27 });
    expect(transport.getState()).toBe("ready");
    expect(transport.input("x")).toBe(true);
    transport.disconnect();
  });

  it("B0: auto-reconnect is bounded and stops after maxAttempts", async () => {
    const sockets: FakeSocket[] = [];
    const transport = new TerminalTransport({
      url: "ws://localhost/ws", sessionId: "session-host-0001",
      socketFactory: (url) => { const s = new FakeSocket(url); sockets.push(s); return s; },
      reconnect: { maxAttempts: 2, baseDelayMs: 1 },
    });
    transport.connect();
    sockets[0].onclose?.({ code: 1006 });
    await new Promise((resolve) => setTimeout(resolve, 15));
    expect(sockets).toHaveLength(2);
    sockets[1].onclose?.({ code: 1006 });
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(sockets).toHaveLength(3);
    sockets[2].onclose?.({ code: 1006 });
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(sockets).toHaveLength(3); // budget exhausted: no further attempts
    transport.disconnect();
  });

  it("B0: intentional stop/disconnect never auto-reconnects", async () => {
    const sockets: FakeSocket[] = [];
    const transport = new TerminalTransport({
      url: "ws://localhost/ws", sessionId: "session-host-0001",
      socketFactory: (url) => { const s = new FakeSocket(url); sockets.push(s); return s; },
      reconnect: { maxAttempts: 3, baseDelayMs: 1 },
    });
    transport.connect();
    sockets[0].emit({ type: "ready", sessionId: "session-host-0001", cols: 48, rows: 27 });
    transport.stop();
    await new Promise((resolve) => setTimeout(resolve, 15));
    expect(sockets).toHaveLength(1);
    expect(transport.getState()).toBe("stopped");
  });

  it("adopts the server-issued session id when none was supplied", () => {
    const sockets: FakeSocket[] = [];
    const transport = new TerminalTransport({
      url: "ws://localhost/ws",
      socketFactory: (url) => { const s = new FakeSocket(url); sockets.push(s); return s; },
    });
    transport.connect();
    sockets[0].emit({ type: "ready", sessionId: "server-issued-42", cols: 48, rows: 27 });
    expect(transport.getSessionId()).toBe("server-issued-42");
    transport.reconnect();
    expect(sockets[1].url).toContain("session=server-issued-42");
  });
});
