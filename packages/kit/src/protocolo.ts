import type { ManifestPanel } from "./manifesto.ts";
import type { Permission } from "./permissoes.ts";
import type { OptionValue } from "./opcoes.ts";
import { cleanThemeVariables, type ThemeVariables } from "./tema.ts";

/**
 * Toda mensagem leva `overlay: 1`. Versão nova muda o número: quem fala a 1 ignora a 2 em vez de entender errado.
 * O formato completo está em docs/protocolo.md.
 */
export const PROTOCOL_VERSION = 1;

/** O que o painel sabe do motor a cada momento. */
export interface PanelState {
  /** O editor está aberto: o painel não recebe o mouse e pode mostrar um exemplo se estiver vazio. */
  editing: boolean;
  visible: boolean;
  /** Em %, como no layout. */
  scale: number;
  opacity: number;
  /** É a cópia da prévia no cartão de opções: pode mostrar dados de exemplo. */
  preview: boolean;
  /** O valor de cada opção que o addon declarou para o painel (`settings` do manifesto), já com os padrões. */
  options?: Record<string, OptionValue>;
}

/** Um painel instalado, como o host o entrega ao motor. */
export interface InstalledPanel {
  /** `addon/painel`: a chave do layout e das mensagens. */
  key: string;
  addon: string;
  addonName: string;
  panel: ManifestPanel;
  /** O endereço absoluto da página do painel. */
  url: string;
  permissions: Permission[];
}

export interface Shortcuts {
  /** O atalho do host que abre e fecha o editor, só para mostrar (ex.: "Ctrl+Shift+O"). */
  edit?: string;
  hide?: string;
}

/**
 * Que página do addon está do outro lado. Painel fica no motor, sobre o jogo; a de fundo e a interface ficam com o
 * host (a de fundo aberta e escondida; a interface onde o host quiser). As três usam o mesmo SDK.
 */
export type PageRole = "panel" | "background" | "interface";

/**
 * Para quem um dado vai dentro do mesmo addon: o id de um painel, "panels" (todos), "background" ou "interface".
 * Sem destino, vai só para o host. Quem leva é sempre o host: as páginas não se falam direto.
 */
export type DataTarget = string;

/** De onde o dado veio: "host", o id de um painel, "background" ou "interface". */
export type DataSource = string;

// Do motor (ou do host, para a página de fundo e a interface) para a página do addon.
export type EngineToPanel =
  | { type: "init"; addon: string; panel: string; role: PageRole; theme: ThemeVariables; state: PanelState }
  | { type: "theme"; theme: ThemeVariables }
  | { type: "state"; state: PanelState }
  | { type: "data"; data: unknown; from?: DataSource }
  | { type: "reply"; id: string; ok: boolean; data?: unknown; error?: string }
  /** O X do cabeçalho do card, num painel que disse que fecha (`closable`): fecha do jeito dele. */
  | { type: "close" };

// Do painel para o motor.
export type PanelToEngine =
  | { type: "ready" }
  /** `width`: a largura que o conteúdo pede, só do painel que ligou `autoWidth`. */
  | { type: "height"; height: number; empty?: boolean; width?: number }
  | { type: "send"; data: unknown; to?: DataTarget }
  | { type: "request"; id: string; name: string; data?: unknown }
  /** O painel sabe fechar (um que abre por atalho, como o mercado): o X do cabeçalho fecha em vez de tirar da tela. */
  | { type: "closable"; closable: boolean };

// Do host para o motor.
export type HostToEngine =
  | { type: "configure"; panels: InstalledPanel[]; theme: ThemeVariables; layout: string | null; shortcuts?: Shortcuts }
  | { type: "theme"; theme: ThemeVariables }
  | { type: "mode"; editing: boolean; hidden: boolean }
  | { type: "data"; panel: string; data: unknown; from?: DataSource }
  | { type: "reply"; panel: string; id: string; ok: boolean; data?: unknown; error?: string };

// Do motor para o host.
export type EngineToHost =
  | { type: "ready" }
  | { type: "layout"; layout: string }
  | { type: "data"; panel: string; data: unknown; to?: DataTarget }
  | { type: "request"; panel: string; addon: string; permissions: Permission[]; id: string; name: string; data?: unknown }
  | { type: "leave" }
  // O mouse entrou num painel (ou saiu de todos): o host deixa a janela receber o mouse só aí.
  | { type: "pointer"; over: boolean }
  // A pessoa clicou no botão do editor sobre o jogo: o host abre o editor (como o atalho de editar).
  | { type: "edit" }
  // Ctrl+roda do mouse no editor dentro de um iframe: o host que mostra o motor reduzido aproxima (1) ou afasta (-1).
  | { type: "zoom"; step: number };

export type Envelope<T> = T & { overlay: typeof PROTOCOL_VERSION };

export function envelope<T extends { type: string }>(message: T): Envelope<T> {
  return { overlay: PROTOCOL_VERSION, ...message };
}

type Shape = Record<string, (value: unknown) => boolean>;

const isString = (value: unknown) => typeof value === "string" && value.length <= 256;
const isBoolean = (value: unknown) => typeof value === "boolean";
const isNumber = (value: unknown) => typeof value === "number" && Number.isFinite(value);
const isObject = (value: unknown) => typeof value === "object" && value !== null && !Array.isArray(value);
const anything = () => true;
const optional = (check: (value: unknown) => boolean) => (value: unknown) => value === undefined || check(value);
const isState = (value: unknown) => {
  if (!isObject(value)) return false;
  const state = value as Record<string, unknown>;
  return isBoolean(state.editing) && isBoolean(state.visible) && isNumber(state.scale) && isNumber(state.opacity) && isBoolean(state.preview);
};
const isPanelList = (value: unknown) =>
  Array.isArray(value) &&
  value.every((item) => {
    if (!isObject(item)) return false;
    const panel = item as Record<string, unknown>;
    return isString(panel.key) && isString(panel.addon) && isString(panel.addonName) && isObject(panel.panel) && isString(panel.url) && Array.isArray(panel.permissions);
  });

const ENGINE_TO_PANEL: Record<EngineToPanel["type"], Shape> = {
  init: { addon: isString, panel: isString, role: (value) => value === "panel" || value === "background" || value === "interface", theme: isObject, state: isState },
  theme: { theme: isObject },
  state: { state: isState },
  data: { data: anything, from: optional(isString) },
  reply: { id: isString, ok: isBoolean, data: anything, error: optional(isString) },
  close: {},
};

const PANEL_TO_ENGINE: Record<PanelToEngine["type"], Shape> = {
  ready: {},
  height: { height: isNumber, empty: optional(isBoolean), width: optional(isNumber) },
  send: { data: anything, to: optional(isString) },
  request: { id: isString, name: isString, data: anything },
  closable: { closable: isBoolean },
};

const HOST_TO_ENGINE: Record<HostToEngine["type"], Shape> = {
  configure: { panels: isPanelList, theme: isObject, layout: (value) => value === null || typeof value === "string", shortcuts: optional(isObject) },
  theme: { theme: isObject },
  mode: { editing: isBoolean, hidden: isBoolean },
  data: { panel: isString, data: anything, from: optional(isString) },
  reply: { panel: isString, id: isString, ok: isBoolean, data: anything, error: optional(isString) },
};

const ENGINE_TO_HOST: Record<EngineToHost["type"], Shape> = {
  ready: {},
  layout: { layout: (value) => typeof value === "string" },
  data: { panel: isString, data: anything, to: optional(isString) },
  request: { panel: isString, addon: isString, permissions: Array.isArray, id: isString, name: isString, data: anything },
  leave: {},
  pointer: { over: isBoolean },
  edit: {},
  zoom: { step: (value) => value === 1 || value === -1 },
};

function parse<T extends { type: string }>(shapes: Record<string, Shape>, data: unknown): T | null {
  if (!isObject(data)) return null;
  const message = data as Record<string, unknown>;
  if (message.overlay !== PROTOCOL_VERSION || typeof message.type !== "string" || !Object.hasOwn(shapes, message.type)) return null;
  const shape = shapes[message.type]!;
  for (const [field, check] of Object.entries(shape)) if (!check(message[field])) return null;
  // O tema passa pelo filtro aqui: quem recebe só aplica variáveis válidas.
  if (isObject(message.theme)) return { ...message, theme: cleanThemeVariables(message.theme) } as unknown as T;
  return message as unknown as T;
}

/** Cada lado só aceita as mensagens da direção dele, com os campos certos; o resto é ignorado. */
export const parseEngineToPanel = (data: unknown) => parse<EngineToPanel>(ENGINE_TO_PANEL, data);
export const parsePanelToEngine = (data: unknown) => parse<PanelToEngine>(PANEL_TO_ENGINE, data);
export const parseHostToEngine = (data: unknown) => parse<HostToEngine>(HOST_TO_ENGINE, data);
export const parseEngineToHost = (data: unknown) => parse<EngineToHost>(ENGINE_TO_HOST, data);

/**
 * O isolamento de cada painel. Painel de outra origem ganha `allow-same-origin`: continua isolado do motor pela
 * política de mesma origem, mas guarda a própria origem (armazenamento e chamadas dele) e o motor pode mandar mensagem
 * só para ela. Painel da mesma origem do motor nunca ganha: com `allow-scripts` e `allow-same-origin` juntos, ele
 * poderia tirar o próprio sandbox e mexer no motor. Fica com origem opaca ("null").
 */
export function panelSandbox(panelUrl: string, engineOrigin: string): string {
  return sameOrigin(panelUrl, engineOrigin) ? "allow-scripts" : "allow-scripts allow-same-origin";
}

/** Para onde o motor manda as mensagens do painel: a origem dele, ou "*" só quando ela é opaca (não há o que pôr). */
export function panelTargetOrigin(panelUrl: string, engineOrigin: string): string {
  return sameOrigin(panelUrl, engineOrigin) ? "*" : new URL(panelUrl).origin;
}

/** A origem que as mensagens do painel trazem: a dele, ou "null" se ele roda com origem opaca. */
export function panelMessageOrigin(panelUrl: string, engineOrigin: string): string {
  return sameOrigin(panelUrl, engineOrigin) ? "null" : new URL(panelUrl).origin;
}

function sameOrigin(url: string, origin: string): boolean {
  return new URL(url, origin).origin === origin;
}

/** Só http e https viram iframe: data:, blob: e javascript: rodariam fora da origem do addon. */
export function isPanelUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/** A mensagem vem de quem esperamos: a mesma janela e a mesma origem. As duas, sempre. */
export function fromExpected(event: { source: unknown; origin: string }, source: unknown, origin: string): boolean {
  return source !== null && event.source === source && event.origin === origin;
}
