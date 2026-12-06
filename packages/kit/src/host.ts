import type { Manifest } from "./manifesto.ts";
import type { Permission } from "./permissoes.ts";
import {
  type DataSource,
  type EngineToHost,
  type EngineToPanel,
  envelope,
  fromExpected,
  type HostToEngine,
  type InstalledPanel,
  isPanelUrl,
  type PageRole,
  type PanelState,
  parseEngineToHost,
  parsePanelToEngine,
  type Shortcuts,
} from "./protocolo.ts";
import type { ThemeVariables } from "./tema.ts";

/**
 * O SDK do lado de quem hospeda (um programa como o NextParty): entrega ao motor os painéis instalados, o tema e os
 * atalhos, guarda o layout e leva os dados entre o motor, a página de fundo, a interface do addon e o próprio host.
 */

/** Por onde o host fala com o motor: postMessage com um iframe ou janela, ou a ponte de um app (Electron). */
export interface Transport {
  send(message: HostToEngine): void;
  listen(listener: (message: EngineToHost) => void): () => void;
}

/** Onde o layout fica. Sem isto, vale o localStorage da origem do host. */
export interface LayoutStorage {
  read(): string | null | Promise<string | null>;
  write(layout: string): void | Promise<void>;
}

export interface HostRequest {
  addon: string;
  /** A chave `addon/painel`, ou "background"/"interface" para as outras páginas. */
  from: string;
  /** As permissões que o addon declarou: o host nega o que não estiver aqui. */
  permissions: Permission[];
  name: string;
  data: unknown;
}

export interface HostOptions {
  transport: Transport;
  panels: InstalledPanel[];
  theme: ThemeVariables;
  shortcuts?: Shortcuts;
  storage?: LayoutStorage;
  /** Dado mandado ao host, sem destino. */
  onData?: (message: { addon: string; from: string; data: unknown }) => void;
  /** Pedido de uma página; o que voltar vira a resposta, e o erro vira recusa. Sem isto, tudo é recusado. */
  onRequest?: (request: HostRequest) => unknown;
  /** A pessoa saiu do editor pelo motor (Esc ou "Concluir"): devolver o foco ao jogo. */
  onLeave?: () => void;
}

export interface Host {
  setPanels(panels: InstalledPanel[]): void;
  setTheme(theme: ThemeVariables): void;
  setMode(mode: { editing: boolean; hidden: boolean }): void;
  /** Manda um dado do host a um painel (`addon/painel`) ou a todos de um addon (`addon/*`). */
  sendData(target: string, data: unknown): void;
  /** Liga a página de fundo ou a interface de um addon, que o host abriu. */
  attachPage(link: PageLink): void;
  destroy(): void;
}

export const LAYOUT_STORAGE_KEY = "overlay.layout.v1";

/** Os painéis do manifesto como o motor os recebe, com o endereço resolvido a partir do manifesto. */
export function installedPanels(manifest: Manifest, manifestUrl: string): InstalledPanel[] {
  if (!manifest.permissions.includes("overlay")) return [];
  return manifest.panels.flatMap((panel) => {
    const url = new URL(panel.url, manifestUrl).href;
    if (!isPanelUrl(url)) return [];
    return [{ key: `${manifest.id}/${panel.id}`, addon: manifest.id, addonName: manifest.name, panel, url, permissions: manifest.permissions }];
  });
}

/** O motor num iframe ou numa janela: só a origem dele recebe, e só ela é ouvida. */
export function windowTransport(target: Window, origin: string, self: Window = window): Transport {
  return {
    send(message) {
      target.postMessage(envelope(message), origin);
    },
    listen(listener) {
      const handle = (event: MessageEvent) => {
        if (!fromExpected(event, target, origin)) return;
        const message = parseEngineToHost(event.data);
        if (message) listener(message);
      };
      self.addEventListener("message", handle);
      return () => self.removeEventListener("message", handle);
    },
  };
}

export function localStorageLayout(key = LAYOUT_STORAGE_KEY): LayoutStorage {
  return {
    read() {
      try {
        return globalThis.localStorage?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    write(layout) {
      try {
        globalThis.localStorage?.setItem(key, layout);
      } catch {
        // Sem armazenamento: vale até fechar.
      }
    },
  };
}

/** A página de fundo ou a interface de um addon, do lado do host. Fala o mesmo protocolo do painel. */
export interface PageLink {
  readonly addon: string;
  readonly role: Exclude<PageRole, "panel">;
  /** As permissões do manifesto do addon, que o host já conferiu ao instalar. */
  readonly permissions: Permission[];
  setTheme(theme: ThemeVariables): void;
  sendData(data: unknown, from: DataSource): void;
  /** Liga as mensagens da página ao host (o `attachPage` chama). */
  bind(handlers: { send: (data: unknown, to: string | undefined) => void; request: (id: string, name: string, data: unknown) => void }): void;
  reply(id: string, ok: boolean, data?: unknown, error?: string): void;
  close(): void;
}

export interface PageOptions {
  /** A janela da página: o `contentWindow` do iframe escondido ou a janela que o host abriu. */
  target: Window;
  /** O endereço da página, para saber a origem dela. */
  url: string;
  addon: string;
  role: Exclude<PageRole, "panel">;
  permissions: Permission[];
  theme: ThemeVariables;
  /**
   * A origem das mensagens da página: a do endereço, ou "null" se o host a abriu num iframe só com `allow-scripts`
   * (o padrão para página da mesma origem do host; ver `panelSandbox`).
   */
  messageOrigin?: string;
  self?: Window;
}

const PAGE_STATE: PanelState = { editing: false, visible: true, scale: 100, opacity: 100, preview: false };

export function connectPage(options: PageOptions): PageLink {
  const self = options.self ?? window;
  const origin = options.messageOrigin ?? new URL(options.url).origin;
  const targetOrigin = origin === "null" ? "*" : origin;
  let theme = options.theme;
  let handlers: Parameters<PageLink["bind"]>[0] | null = null;
  const post = (message: EngineToPanel) => options.target.postMessage(envelope(message), targetOrigin);
  const handle = (event: MessageEvent) => {
    if (!fromExpected(event, options.target, origin)) return;
    const message = parsePanelToEngine(event.data);
    if (!message) return;
    if (message.type === "ready") post({ type: "init", addon: options.addon, panel: options.role, role: options.role, theme, state: PAGE_STATE });
    else if (message.type === "send") handlers?.send(message.data, message.to);
    else if (message.type === "request") handlers?.request(message.id, message.name, message.data);
  };
  self.addEventListener("message", handle);
  return {
    addon: options.addon,
    role: options.role,
    permissions: options.permissions,
    setTheme(next) {
      theme = next;
      post({ type: "theme", theme: next });
    },
    sendData(data, from) {
      post({ type: "data", data, from });
    },
    bind(next) {
      handlers = next;
    },
    reply(id, ok, data, error) {
      post(error === undefined ? { type: "reply", id, ok, data } : { type: "reply", id, ok, data, error });
    },
    close() {
      self.removeEventListener("message", handle);
      handlers = null;
    },
  };
}

export function createHost(options: HostOptions): Host {
  const storage = options.storage ?? localStorageLayout();
  let panels = options.panels;
  let theme = options.theme;
  let mode = { editing: false, hidden: false };
  const pages = new Set<PageLink>();

  async function configure(): Promise<void> {
    let layout: string | null = null;
    try {
      layout = await storage.read();
    } catch {
      // Layout ilegível: o motor usa o lugar do manifesto.
    }
    options.transport.send({ type: "configure", panels, theme, layout, ...(options.shortcuts ? { shortcuts: options.shortcuts } : {}) });
    options.transport.send({ type: "mode", ...mode });
  }

  /** Leva um dado dentro do mesmo addon. Nunca cruza de um addon a outro. */
  function route(addon: string, from: DataSource, to: string | undefined, data: unknown): void {
    if (to === undefined) {
      options.onData?.({ addon, from, data });
      return;
    }
    if (to === "background" || to === "interface") {
      for (const page of pages) if (page.addon === addon && page.role === to) page.sendData(data, from);
      return;
    }
    for (const panel of panels) {
      if (panel.addon === addon && (to === "panels" || panel.panel.id === to)) options.transport.send({ type: "data", panel: panel.key, data, from });
    }
  }

  async function answer(request: HostRequest, reply: (ok: boolean, data?: unknown, error?: string) => void): Promise<void> {
    if (!options.onRequest) {
      reply(false, undefined, "o host não atende pedidos");
      return;
    }
    try {
      reply(true, await options.onRequest(request));
    } catch (error) {
      reply(false, undefined, error instanceof Error ? error.message : "recusado");
    }
  }

  const stop = options.transport.listen((message) => {
    switch (message.type) {
      case "ready":
        void configure();
        return;
      case "layout":
        void storage.write(message.layout);
        return;
      case "leave":
        mode = { ...mode, editing: false };
        options.onLeave?.();
        return;
      case "data": {
        const panel = panels.find((item) => item.key === message.panel);
        if (panel) route(panel.addon, panel.panel.id, message.to, message.data);
        return;
      }
      case "request": {
        const panel = panels.find((item) => item.key === message.panel);
        if (!panel) return;
        // As permissões valem as do host, não as que a mensagem diz.
        void answer({ addon: panel.addon, from: panel.key, permissions: panel.permissions, name: message.name, data: message.data }, (ok, data, error) =>
          options.transport.send(error === undefined ? { type: "reply", panel: panel.key, id: message.id, ok, data } : { type: "reply", panel: panel.key, id: message.id, ok, data, error }),
        );
      }
    }
  });

  return {
    setPanels(next) {
      panels = next;
      void configure();
    },
    setTheme(next) {
      theme = next;
      options.transport.send({ type: "theme", theme: next });
      for (const page of pages) page.setTheme(next);
    },
    setMode(next) {
      mode = next;
      options.transport.send({ type: "mode", ...next });
    },
    sendData(target, data) {
      const [addon, panel] = target.split("/");
      if (!addon || !panel) return;
      for (const item of panels) if (item.addon === addon && (panel === "*" || item.panel.id === panel)) options.transport.send({ type: "data", panel: item.key, data, from: "host" });
    },
    attachPage(link) {
      pages.add(link);
      link.bind({
        send: (data, to) => route(link.addon, link.role, to, data),
        request: (id, name, data) =>
          void answer({ addon: link.addon, from: link.role, permissions: link.permissions, name, data }, (ok, value, error) => link.reply(id, ok, value, error)),
      });
    },
    destroy() {
      stop();
      for (const page of pages) page.close();
      pages.clear();
    },
  };
}
