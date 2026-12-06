import { type EngineToHost, envelope, type HostToEngine, parseHostToEngine } from "@overlay/kit";

/** A conversa do motor com quem o hospeda. */
export interface HostLink {
  send(message: EngineToHost): void;
  listen(listener: (message: HostToEngine) => void): () => void;
}

/**
 * A ponte que um app (Electron, por exemplo) põe na janela pelo preload, quando o motor abre direto numa janela sua,
 * sem página-mãe. O app confere a origem do lado dele.
 */
interface Bridge {
  send(message: unknown): void;
  listen(listener: (message: unknown) => void): () => void;
}

/**
 * Quem pode configurar o motor. A primeira mensagem `configure` da janela-mãe fixa a origem do host; depois só ela é
 * ouvida e só ela recebe. Com `?host=<origem>` no endereço, só essa origem pode ser a primeira.
 */
export class HostGate {
  origin: string | null = null;
  private readonly expected: string | null;

  constructor(expected: string | null) {
    this.expected = expected;
  }

  accept(event: { source: unknown; origin: string; data: unknown }, parent: unknown): HostToEngine | null {
    if (parent === null || event.source !== parent) return null;
    const message = parseHostToEngine(event.data);
    if (!message) return null;
    if (this.origin === null) {
      if (message.type !== "configure") return null;
      if (this.expected !== null && event.origin !== this.expected) return null;
      this.origin = event.origin;
      return message;
    }
    return event.origin === this.origin ? message : null;
  }

  /** Antes da origem ser conhecida, só o "ready" sai, sem nada dentro. */
  target(message: EngineToHost): string | null {
    if (this.origin !== null) return this.origin === "null" ? "*" : this.origin;
    return message.type === "ready" ? (this.expected ?? "*") : null;
  }
}

export function connectHost(self: Window = window): HostLink {
  const bridge = (self as unknown as { overlayBridge?: Bridge }).overlayBridge;
  if (bridge) {
    return {
      send: (message) => bridge.send(envelope(message)),
      listen: (listener) =>
        bridge.listen((data) => {
          const message = parseHostToEngine(data);
          if (message) listener(message);
        }),
    };
  }
  const parent = self.parent === self ? null : self.parent;
  const gate = new HostGate(new URLSearchParams(self.location.search).get("host"));
  const listeners = new Set<(message: HostToEngine) => void>();
  self.addEventListener("message", (event) => {
    const message = gate.accept(event, parent);
    if (message) for (const listener of listeners) listener(message);
  });
  return {
    send(message) {
      const target = gate.target(message);
      if (parent && target) parent.postMessage(envelope(message), target);
    },
    listen(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
