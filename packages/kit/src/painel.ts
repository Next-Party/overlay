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
  /**
   * Informa também a largura que o conteúdo pede, com cada linha inteira, sem quebrar (padrão: não). O motor abre o
   * painel exatamente nessa largura (nunca mais estreito que a barra de título, nunca mais largo que 60% da tela) até a
   * pessoa escolher outra pela borda. Bom para tabela e lista cujas colunas a pessoa escolhe; texto corrido longo
   * pediria a largura do teto.
   */
  autoWidth?: boolean;
  /** Quanto espera a resposta de um pedido. */
  requestTimeoutMs?: number;
  /**
   * No painel sobre o jogo, um clique num campo de texto pede o teclado ao host (`overlay.interact`) e o devolve ao
   * sair do campo (padrão: sim). A janela do motor não pega o foco sozinha, para o jogo não minimizar: sem isso, o
   * campo recebe o clique, mas as teclas continuam indo para o jogo.
   */
  autoKeyboard?: boolean;
  /** Para os testes: a janela desta página e a de quem hospeda. */
  window?: Window;
  host?: Window;
}

/**
 * A ponte que um app (Electron, por exemplo) põe na janela pelo preload, quando abre a página direto numa janela sua,
 * sem página-mãe nem quem a abriu. O app confere do lado dele quem é a página; aqui as mensagens são as mesmas.
 */
export interface OverlayBridge {
  send(message: unknown): void;
  listen(listener: (message: unknown) => void): () => void;
}

/** O prefixo do `from` das partilhas entre addons (o mesmo do host). */
const SHARED_FROM = "shared:";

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
  /** Publica `value` na chave, para os addons do mesmo jogo que a ouvem (a chave precisa estar em `shares`). */
  share(key: string, value: unknown): void;
  /**
   * Recebe o que outro addon do mesmo jogo publica na chave (precisa estar em `listens`). O último valor já publicado
   * chega logo depois de assinar. Devolve a função que desliga.
   */
  onShared(key: string, listener: (value: unknown) => void): () => void;
  /**
   * O X do cabeçalho do card, para o painel que abre e fecha (pelo atalho, como o mercado): com um ouvinte, o clique no
   * X chama o ouvinte, que fecha do jeito do addon. Sem ouvinte, o X tira o painel da tela (volta pelo editor).
   * Devolve a função que desliga.
   */
  onClose(listener: () => void): () => void;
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
  // Sem mãe nem quem abriu, numa janela de app: a ponte do preload, se houver.
  const bridge = host === self ? ((self as unknown as { overlayBridge?: OverlayBridge }).overlayBridge ?? null) : null;
  const standalone = host === self && bridge === null;
  const document = self.document;
  let parentOrigin: string | null = null;
  let info: PanelInfo | null = null;
  let state: PanelState | null = null;
  let theme: ThemeVariables = {};
  let applied: string[] = [];
  let lastHeight = -1;
  let lastWidth = -1;
  let mutations: MutationObserver | null = null;
  let nextId = 0;
  const pending = new Map<string, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  const listeners = { init: new Set<(info: PanelInfo, state: PanelState) => void>(), state: new Set<(state: PanelState) => void>(), theme: new Set<(theme: ThemeVariables) => void>(), data: new Set<(data: unknown, from: DataSource | undefined) => void>() };
  /** Os ouvintes de cada chave partilhada; a assinatura no host sai uma vez por chave, depois do `init`. */
  const sharedListeners = new Map<string, Set<(value: unknown) => void>>();
  const closeListeners = new Set<() => void>();
  /** Diz ao motor se há X no cabeçalho (o painel tem quem feche). */
  const postClosable = () => {
    if (info?.role === "panel") post({ type: "closable", closable: closeListeners.size > 0 });
  };
  const subscribed = new Set<string>();

  function post(message: PanelToEngine): void {
    if (standalone) return;
    if (bridge) {
      bridge.send(envelope(message));
      return;
    }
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
    receive(event.data, event.origin);
  }

  function receive(data: unknown, origin: string): void {
    const message = parseEngineToPanel(data);
    if (!message) return;
    if (parentOrigin === null) {
      if (message.type !== "init") return;
      if (!bridge && options.allowedOrigins && !options.allowedOrigins.includes(origin)) return;
      parentOrigin = origin;
      clearInterval(readyTimer);
      info = { addon: message.addon, panel: message.panel, role: message.role };
      setTheme(message.theme);
      setState(message.state);
      for (const listener of listeners.init) listener(info, message.state);
      for (const key of sharedListeners.keys()) listenShared(key);
      if (closeListeners.size > 0) postClosable();
      measure();
      return;
    }
    if (origin !== parentOrigin) return;
    switch (message.type) {
      case "init":
        // Outro init da mesma origem: o motor recarregou. Vale o estado novo.
        setTheme(message.theme);
        setState(message.state);
        if (closeListeners.size > 0) postClosable();
        return;
      case "close":
        for (const listener of closeListeners) listener();
        return;
      case "theme":
        setTheme(message.theme);
        return;
      case "state":
        setState(message.state);
        return;
      case "data":
        // A partilha de outro addon vai só a quem assinou a chave.
        if (message.from?.startsWith(SHARED_FROM)) {
          for (const listener of sharedListeners.get(message.from.slice(SHARED_FROM.length)) ?? []) listener(message.data);
          return;
        }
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

  /** A largura do conteúdo com cada linha inteira: o `<body>` em `max-content` por um instante, sem desenhar. */
  function naturalWidth(): number | undefined {
    const body = document.body;
    if (!options.autoWidth || !body) return undefined;
    const before = body.style.width;
    body.style.width = "max-content";
    const width = Math.ceil(body.getBoundingClientRect().width);
    body.style.width = before;
    // A troca de estilo acima é da própria medida: o observador de mudanças não pode medir de novo por causa dela.
    mutations?.takeRecords();
    return width > 0 ? width : undefined;
  }

  function measure(): void {
    if (options.autoHeight === false || parentOrigin === null) return;
    const width = naturalWidth();
    const height = Math.ceil(document.body?.scrollHeight ?? document.documentElement.scrollHeight);
    if (height !== lastHeight || (width !== undefined && width !== lastWidth)) {
      lastHeight = height;
      if (width !== undefined) lastWidth = width;
      // Sem nada desenhado, o painel está vazio: o motor o esconde fora do editor (e o mostra quando abrir).
      post({ type: "height", height, ...(height === 0 ? { empty: true } : {}), ...(width === undefined ? {} : { width }) });
    }
  }

  /** Pede ao host a chave e entrega o último valor que ele guardou. */
  function listenShared(key: string): void {
    if (subscribed.has(key) || parentOrigin === null) return;
    subscribed.add(key);
    request("shared.listen", { key }).then(
      (reply) => {
        if (typeof reply === "object" && reply !== null && "value" in reply) for (const listener of sharedListeners.get(key) ?? []) listener((reply as { value: unknown }).value);
      },
      () => subscribed.delete(key),
    );
  }

  function request(name: string, data?: unknown): Promise<unknown> {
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
  }

  /** O kit pediu o teclado por um campo de texto e ainda não devolveu. */
  let typing = false;
  /** A própria página pediu o teclado (`overlay.interact` pelo `request`): o kit não devolve por ela. */
  let held = false;
  const editable = (target: EventTarget | null): target is HTMLElement => {
    if (!target || typeof (target as HTMLElement).matches !== "function") return false;
    const element = target as HTMLElement;
    if (element.isContentEditable) return true;
    if (element.matches("textarea, select")) return true;
    return element.matches("input") && !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"].includes((element as HTMLInputElement).type);
  };
  function onPointerDown(event: Event): void {
    if (options.autoKeyboard === false || info?.role !== "panel" || !editable(event.target)) return;
    const field = event.target;
    // Já com o teclado (o campo ou a própria página pediu): nada a pedir.
    if (typing || held) return;
    typing = true;
    // A janela só aceita o teclado depois que o host a deixa pegar o foco: o campo ganha o foco de novo em seguida.
    request("overlay.interact", { on: true }).then(
      () => field.focus(),
      () => {
        typing = false;
      },
    );
  }
  function onFocusOut(): void {
    if (!typing) return;
    // Trocar de um campo para outro também passa por aqui: espera o foco novo antes de devolver o teclado.
    setTimeout(() => {
      if (!typing) return;
      const active = document.activeElement;
      if (document.hasFocus() && editable(active)) return;
      typing = false;
      if (held) return;
      request("overlay.interact", { on: false }).catch(() => undefined);
    }, 0);
  }
  function onKeyDown(event: KeyboardEvent): void {
    if (typing && event.key === "Escape") (document.activeElement as HTMLElement | null)?.blur();
  }
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("focusout", onFocusOut, true);
  document.addEventListener("keydown", onKeyDown, true);

  // Pela ponte, quem manda é o app: a origem é a dele, conferida do lado de lá.
  const stopBridge = bridge ? bridge.listen((data) => receive(data, "bridge")) : null;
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
  // Com a largura do conteúdo, mudar o texto sem mudar o tamanho (uma linha que passou a cortar) também mede de novo.
  const MutationObserverClass = (self as unknown as { MutationObserver?: typeof MutationObserver }).MutationObserver;
  let measuring = false;
  mutations =
    options.autoWidth && options.autoHeight !== false && MutationObserverClass
      ? new MutationObserverClass(() => {
          if (measuring) return;
          measuring = true;
          queueMicrotask(() => {
            measuring = false;
            measure();
          });
        })
      : null;
  if (mutations && document.body) mutations.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["class", "style"] });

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
    onClose(listener) {
      closeListeners.add(listener);
      if (closeListeners.size === 1) postClosable();
      return () => {
        if (closeListeners.delete(listener) && closeListeners.size === 0) postClosable();
      };
    },
    send(data, to) {
      post(to === undefined ? { type: "send", data } : { type: "send", data, to });
    },
    request(name, data) {
      if (name === "overlay.interact") held = typeof data === "object" && data !== null && (data as { on?: unknown }).on === true;
      return request(name, data);
    },
    share(key, value) {
      request("shared.publish", { key, value }).catch(() => undefined);
    },
    onShared(key, listener) {
      const set = sharedListeners.get(key) ?? new Set();
      set.add(listener);
      sharedListeners.set(key, set);
      listenShared(key);
      return () => set.delete(listener);
    },
    reportHeight(height, empty) {
      const value = Math.max(0, Math.ceil(height ?? document.body?.scrollHeight ?? 0));
      lastHeight = value;
      const width = naturalWidth();
      if (width !== undefined) lastWidth = width;
      post({ type: "height", height: value, ...(empty === undefined ? {} : { empty }), ...(width === undefined ? {} : { width }) });
    },
    close() {
      self.removeEventListener("message", onMessage);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("focusout", onFocusOut, true);
      document.removeEventListener("keydown", onKeyDown, true);
      stopBridge?.();
      clearInterval(readyTimer);
      observer?.disconnect();
      mutations?.disconnect();
      for (const wait of pending.values()) {
        clearTimeout(wait.timer);
        wait.reject(new Error("conexão fechada"));
      }
      pending.clear();
    },
  };
}

/** O estilo da caixa que rola: barra fina nas cores do tema, sem setas, e as bordas que somem onde há mais linhas. */
const SCROLL_STYLE = `
[data-overlay-rolagem] {
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  --overlay-rolagem-borda: 14px;
}
[data-overlay-rolagem]::-webkit-scrollbar { width: 5px; }
[data-overlay-rolagem]::-webkit-scrollbar-button { display: none; height: 0; }
[data-overlay-rolagem]::-webkit-scrollbar-track { background: transparent; }
[data-overlay-rolagem]::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: color-mix(in srgb, var(--overlay-text-muted, currentColor) 40%, transparent);
}
[data-overlay-rolagem]:hover::-webkit-scrollbar-thumb { background: var(--overlay-text-muted, currentColor); }
[data-overlay-rolagem][data-mais-abaixo] {
  mask-image: linear-gradient(to bottom, black calc(100% - var(--overlay-rolagem-borda)), transparent);
}
[data-overlay-rolagem][data-mais-acima] {
  mask-image: linear-gradient(to top, black calc(100% - var(--overlay-rolagem-borda)), transparent);
}
[data-overlay-rolagem][data-mais-acima][data-mais-abaixo] {
  mask-image: linear-gradient(to bottom, transparent, black var(--overlay-rolagem-borda), black calc(100% - var(--overlay-rolagem-borda)), transparent);
}
`;

const styled = new WeakSet<Document>();
const watched = new WeakSet<HTMLElement>();

/** Marca as bordas da caixa onde ainda há linhas escondidas (somem num degradê, para dizer que rola). */
function markEdges(box: HTMLElement): void {
  const above = box.scrollTop > 1;
  const below = box.scrollTop + box.clientHeight < box.scrollHeight - 1;
  box.toggleAttribute("data-mais-acima", above);
  box.toggleAttribute("data-mais-abaixo", below);
}

/**
 * Mostra só as primeiras `rows` linhas de uma lista ou tabela e deixa o resto rolar por dentro: é o que a opção "Linhas"
 * de um painel quer dizer (quantas aparecem de uma vez, não quantas existem). O `box` é a caixa que rola; as linhas são
 * os elementos de `rowSelector` dentro dela. Com menos linhas que o limite (ou `rows` 0), a caixa volta ao normal.
 * Chame de novo depois de cada desenho. A barra é fina e segue o tema, e a borda de cima ou de baixo some num degradê
 * enquanto houver linhas escondidas daquele lado. Cabeçalho de tabela fica melhor fora da caixa (o que rola some sob
 * o degradê, não por trás de um cabeçalho opaco).
 */
export function showRows(box: HTMLElement, rows: number, rowSelector = "tbody tr, li"): void {
  const items = box.querySelectorAll<HTMLElement>(rowSelector);
  if (!(rows > 0) || items.length <= rows) {
    box.style.maxHeight = "";
    box.removeAttribute("data-overlay-rolagem");
    box.removeAttribute("data-mais-acima");
    box.removeAttribute("data-mais-abaixo");
    return;
  }
  const doc = box.ownerDocument;
  if (!styled.has(doc)) {
    styled.add(doc);
    const style = doc.createElement("style");
    style.textContent = SCROLL_STYLE;
    doc.head.append(style);
  }
  box.setAttribute("data-overlay-rolagem", "");
  const last = items[Math.floor(rows) - 1]!;
  // Com a caixa já rolada, as linhas sobem junto: o `scrollTop` volta a medida para o topo do conteúdo.
  const height = last.getBoundingClientRect().bottom - box.getBoundingClientRect().top + box.scrollTop;
  box.style.maxHeight = `${Math.ceil(height)}px`;
  if (!watched.has(box)) {
    watched.add(box);
    box.addEventListener("scroll", () => markEdges(box), { passive: true });
  }
  markEdges(box);
}
