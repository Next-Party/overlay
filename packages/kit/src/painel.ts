import {
  type DataSource,
  type DataTarget,
  envelope,
  type PageRole,
  type PanelState,
  type PanelToEngine,
  parseEngineToPanel,
} from "./protocolo.ts";
import { applyThemeVariables, type ThemeVariables } from "./tema.ts";

/**
 * O SDK de dentro do addon: roda no painel (no iframe do motor), na página de fundo e na interface (com o host). A
 * conexão é a mesma nos três casos; só muda quem está do outro lado.
 */
export interface PanelOptions {
  /**
   * As origens de quem pode hospedar esta página. Sem a lista, vale a primeira que mandar o `init` pela janela-mãe, e
   * depois só ela. Addon publicado deve listar as origens que conhece.
   */
  allowedOrigins?: string[];
  /** Aplica o tema no `<html>` (padrão: sim). */
  applyTheme?: boolean;
  /** Informa a altura do conteúdo sozinho, a cada mudança (padrão: sim). */
  autoHeight?: boolean;
  /** Quanto espera a resposta de um pedido. */
  requestTimeoutMs?: number;
  /** Para os testes: a janela desta página e a de quem hospeda. */
  window?: Window;
  host?: Window;
}

export interface PanelInfo {
  addon: string;
  panel: string;
  role: PageRole;
}

export interface PanelConnection {
  /** Preenchido depois do `init`. */
  readonly info: PanelInfo | null;
  readonly state: PanelState | null;
  readonly theme: ThemeVariables;
  /** Sem janela-mãe (a página aberta sozinha, para desenvolver): nada é mandado. */
  readonly standalone: boolean;
  onInit(listener: (info: PanelInfo, state: PanelState) => void): () => void;
  onState(listener: (state: PanelState) => void): () => void;
  onTheme(listener: (theme: ThemeVariables) => void): () => void;
  onData(listener: (data: unknown, from: DataSource | undefined) => void): () => void;
  /** Manda um dado ao host ou, com `to`, a outra página do mesmo addon pelo host. */
  send(data: unknown, to?: DataTarget): void;
  /** Pede algo ao host (o que ele oferece e a permissão que exige são dele). */
  request(name: string, data?: unknown): Promise<unknown>;
  /** A altura do conteúdo em px; `empty` esconde o painel fora do editor. */
  reportHeight(height?: number, empty?: boolean): void;
  close(): void;
}

const READY_EVERY_MS = 250;
const READY_TRIES = 40;

export function connectPanel(options: PanelOptions = {}): PanelConnection {
  const self = options.window ?? window;
  // No iframe, quem hospeda é a janela-mãe; na janela que o host abriu (a interface), é quem abriu.
  const host: Window = options.host ?? (self.parent !== self ? self.parent : ((self.opener as Window | null) ?? self));
  const standalone = host === self;
  const document = self.document;
  let parentOrigin: string | null = null;
  let info: PanelInfo | null = null;
  let state: PanelState | null = null;
  let theme: ThemeVariables = {};
  let applied: string[] = [];
  let lastHeight = -1;
  let nextId = 0;
  const pending = new Map<string, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  const listeners = { init: new Set<(info: PanelInfo, state: PanelState) => void>(), state: new Set<(state: PanelState) => void>(), theme: new Set<(theme: ThemeVariables) => void>(), data: new Set<(data: unknown, from: DataSource | undefined) => void>() };

  function post(message: PanelToEngine): void {
    if (standalone) return;
    // Antes do `init` só sai o "ready", que não leva nada: ainda não se sabe a origem de quem hospeda.
    if (parentOrigin === null) {
      if (message.type === "ready") host.postMessage(envelope(message), "*");
      return;
    }
    // Hospedeiro com origem opaca ("null") não tem nome para pôr no destino.
    host.postMessage(envelope(message), parentOrigin === "null" ? "*" : parentOrigin);
  }

  function setTheme(next: ThemeVariables): void {
    theme = next;
    if (options.applyTheme !== false) applied = applyThemeVariables(document.documentElement, next, applied);
    for (const listener of listeners.theme) listener(next);
  }

  function setState(next: PanelState): void {
    state = next;
    document.documentElement.dataset.overlayEditing = String(next.editing);
    document.documentElement.dataset.overlayPreview = String(next.preview);
    for (const listener of listeners.state) listener(next);
  }

  function onMessage(event: MessageEvent): void {
    if (event.source !== host) return;
    const message = parseEngineToPanel(event.data);
    if (!message) return;
    if (parentOrigin === null) {
      if (message.type !== "init") return;
      if (options.allowedOrigins && !options.allowedOrigins.includes(event.origin)) return;
      parentOrigin = event.origin;
      clearInterval(readyTimer);
      info = { addon: message.addon, panel: message.panel, role: message.role };
      setTheme(message.theme);
      setState(message.state);
      for (const listener of listeners.init) listener(info, message.state);
      measure();
      return;
    }
    if (event.origin !== parentOrigin) return;
    switch (message.type) {
      case "init":
        // Outro init da mesma origem: o motor recarregou. Vale o estado novo.
        setTheme(message.theme);
        setState(message.state);
        return;
      case "theme":
        setTheme(message.theme);
        return;
      case "state":
        setState(message.state);
        return;
      case "data":
        for (const listener of listeners.data) listener(message.data, message.from);
        return;
      case "reply": {
        const wait = pending.get(message.id);
        if (!wait) return;
        pending.delete(message.id);
        clearTimeout(wait.timer);
        if (message.ok) wait.resolve(message.data);
        else wait.reject(new Error(message.error ?? "recusado"));
      }
    }
  }

  function measure(): void {
    if (options.autoHeight === false || parentOrigin === null) return;
    const height = Math.ceil(document.body?.scrollHeight ?? document.documentElement.scrollHeight);
    if (height !== lastHeight) {
      lastHeight = height;
      post({ type: "height", height });
    }
  }

  self.addEventListener("message", onMessage);
  let tries = 0;
  // O "ready" se repete até o `init` chegar: o motor pode ainda não ter posto o ouvido quando a página carrega.
  const readyTimer = setInterval(() => {
    if (++tries > READY_TRIES || parentOrigin !== null) clearInterval(readyTimer);
    else post({ type: "ready" });
  }, READY_EVERY_MS);
  post({ type: "ready" });
  const ResizeObserverClass = (self as unknown as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
  const observer = ResizeObserverClass && options.autoHeight !== false ? new ResizeObserverClass(measure) : null;
  // O `<body>`, não o `<html>`: dentro do iframe o `<html>` tem a altura do iframe e não muda com o conteúdo.
  if (observer) observer.observe(document.body ?? document.documentElement);

  function subscribe<T>(set: Set<T>, listener: T): () => void {
    set.add(listener);
    return () => set.delete(listener);
  }

  return {
    get info() {
      return info;
    },
    get state() {
      return state;
    },
    get theme() {
      return theme;
    },
    standalone,
    onInit: (listener) => subscribe(listeners.init, listener),
    onState: (listener) => subscribe(listeners.state, listener),
    onTheme: (listener) => subscribe(listeners.theme, listener),
    onData: (listener) => subscribe(listeners.data, listener),
    send(data, to) {
      post(to === undefined ? { type: "send", data } : { type: "send", data, to });
    },
    request(name, data) {
      if (parentOrigin === null) return Promise.reject(new Error("sem conexão com o host"));
      const id = `r${++nextId}`;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error("sem resposta"));
        }, options.requestTimeoutMs ?? 10_000);
        pending.set(id, { resolve, reject, timer });
        post({ type: "request", id, name, data });
      });
    },
    reportHeight(height, empty) {
      const value = Math.max(0, Math.ceil(height ?? document.body?.scrollHeight ?? 0));
      lastHeight = value;
      post(empty === undefined ? { type: "height", height: value } : { type: "height", height: value, empty });
    },
    close() {
      self.removeEventListener("message", onMessage);
      clearInterval(readyTimer);
      observer?.disconnect();
      for (const wait of pending.values()) {
        clearTimeout(wait.timer);
        wait.reject(new Error("conexão fechada"));
      }
      pending.clear();
    },
  };
}
