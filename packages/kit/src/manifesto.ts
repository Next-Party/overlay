import { type AddonShortcut, validateShortcuts } from "./atalhos.ts";
import { type PanelSetting, validateSettings } from "./opcoes.ts";
import { type AddonFolder, validateFolders } from "./pastas.ts";
import { isPermission, type Permission } from "./permissoes.ts";

/** Um painel que o addon põe sobre o jogo. */
export interface ManifestPanel {
  /** Único dentro do addon, em kebab-case. */
  id: string;
  name: string;
  /** A página do painel, absoluta (https) ou relativa ao manifesto. Abre num iframe isolado do motor. */
  url: string;
  /** Largura em px no tamanho 100%. */
  width: number;
  /** Onde nasce: fração do espaço livre da tela (0 = esquerda/em cima, 1 = direita/embaixo). */
  position: { x: number; y: number };
  /** As opções do painel que a pessoa ajusta no cartão de opções, ao lado da prévia (veja opcoes.ts). */
  settings?: PanelSetting[];
}

/** O manifesto de um addon. Formato documentado em docs/manifesto.md e em manifesto.schema.json. */
export interface Manifest {
  id: string;
  name: string;
  /** O jogo, em kebab-case (ex.: "eve-online"). */
  game: string;
  description: string;
  version: string;
  /** A página própria do addon, com tudo o que ele mostra fora do jogo. Quem hospeda escolhe como exibir. */
  interface: string;
  panels: ManifestPanel[];
  /**
   * A página de fundo, sem tela, que o host mantém aberta e escondida enquanto o addon está instalado. É onde ficam os
   * vigias (ler um log a cada poucos segundos, acompanhar uma rota). Usa o mesmo SDK do painel.
   */
  background?: string;
  permissions: Permission[];
  /** O tema padrão do addon, pelo id da pasta em temas/. A pessoa pode trocar. */
  theme?: string;
  /**
   * As chaves que este addon publica para os outros addons do mesmo jogo (ex.: "eve.intel-systems"). Sem a chave aqui,
   * o host recusa a publicação: quem instala vê o que sai de um addon para outro.
   */
  shares?: string[];
  /** As chaves de outros addons do mesmo jogo que este addon quer receber. Sem a chave aqui, nada chega. */
  listens?: string[];
  /** Os atalhos de teclado do addon (veja atalhos.ts): o host mostra, guarda a tecla escolhida e avisa a cada aperto. */
  shortcuts?: AddonShortcut[];
  /**
   * O que o addon lê e manda, em frases curtas, para quem instala ler antes (o preview). Completa a lista de
   * permissões: "consulta o câmbio no site oficial", "nada sai do seu PC".
   */
  access?: string[];
  /** O ícone do addon (quadrado, png/svg/webp), na origem do addon. */
  icon?: string;
  /** As pastas do PC que o addon lê ou onde grava os arquivos dele (veja pastas.ts). */
  folders?: AddonFolder[];
}

export type Validation<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const MANIFEST_KEYS = ["id", "name", "game", "description", "version", "interface", "panels", "background", "permissions", "theme", "shares", "listens", "shortcuts", "access", "icon", "folders"];
/** Chave de partilha: minúsculas e números, em partes separadas por ponto ou hífen ("eve.intel-systems"). */
const SHARE_KEY = /^[a-z0-9]+([.-][a-z0-9]+)*$/;

/** Chaves demais numa lista viram um canal aberto entre addons. */
export const MAX_SHARE_KEYS = 32;
const PANEL_KEYS = ["id", "name", "url", "width", "position", "settings"];

/** Nomes das outras páginas do addon nas mensagens (`to`): nenhum painel pode usar. */
export const RESERVED_PANEL_IDS = ["background", "interface"];

/** Frases demais no preview ninguém lê. */
export const MAX_ACCESS_LINES = 8;

/** Painéis demais num addon só viram uma tela cheia de iframes. */
export const MAX_PANELS = 16;

export function isShareKey(value: unknown): value is string {
  return typeof value === "string" && value.length <= 64 && SHARE_KEY.test(value);
}

export function isKebab(value: unknown, max = 64): value is string {
  return typeof value === "string" && value.length <= max && KEBAB.test(value);
}

/**
 * Endereço que o manifesto pode apontar: https, http só na própria máquina (para desenvolver) ou caminho relativo ao
 * manifesto. Fora isso (javascript:, data:, //outro-host) daria ao addon um jeito de rodar fora da origem dele.
 */
export function isAddonUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return false;
    }
    if (url.username || url.password) return false;
    if (url.protocol === "https:") return true;
    return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  }
  // Relativo: nada de "//host" nem barra invertida, que alguns navegadores leem como "/".
  return !value.startsWith("//") && !value.includes("\\") && !/\s/.test(value);
}

function text(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

function fraction(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

function pixels(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unknownKeys(value: Record<string, unknown>, allowed: string[], path: string, errors: string[]): void {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) errors.push(`${path}${key}: campo desconhecido`);
}

function validatePanel(value: unknown, index: number, errors: string[]): void {
  const path = `panels[${index}].`;
  if (!isObject(value)) {
    errors.push(`panels[${index}]: precisa ser um objeto`);
    return;
  }
  unknownKeys(value, PANEL_KEYS, path, errors);
  if (!isKebab(value.id)) errors.push(`${path}id: kebab-case, até 64 letras`);
  else if (RESERVED_PANEL_IDS.includes(value.id)) errors.push(`${path}id: "${value.id}" é reservado para as páginas do addon`);
  if (!text(value.name, 60)) errors.push(`${path}name: texto de 1 a 60 letras`);
  if (!isAddonUrl(value.url)) errors.push(`${path}url: https, http local ou caminho relativo`);
  if (!pixels(value.width, 40, 2000)) errors.push(`${path}width: inteiro de 40 a 2000`);
  const position = value.position;
  if (!isObject(position) || !fraction(position.x) || !fraction(position.y)) {
    errors.push(`${path}position: { x, y } entre 0 e 1`);
  } else {
    unknownKeys(position, ["x", "y"], `${path}position.`, errors);
  }
  if (value.settings !== undefined) validateSettings(value.settings, `${path}settings`, errors);
}

/** Confere o manifesto inteiro; as mensagens dizem o campo e o que faltou, para a revisão do PR. */
export function validateManifest(value: unknown): Validation<Manifest> {
  const errors: string[] = [];
  if (!isObject(value)) return { ok: false, errors: ["o manifesto precisa ser um objeto"] };
  unknownKeys(value, MANIFEST_KEYS, "", errors);
  if (!isKebab(value.id)) errors.push("id: kebab-case, até 64 letras");
  if (!text(value.name, 60)) errors.push("name: texto de 1 a 60 letras");
  if (!isKebab(value.game)) errors.push("game: kebab-case, até 64 letras");
  if (!text(value.description, 300)) errors.push("description: texto de 1 a 300 letras");
  if (typeof value.version !== "string" || !SEMVER.test(value.version)) errors.push("version: no formato 1.2.3");
  if (!isAddonUrl(value.interface)) errors.push("interface: https, http local ou caminho relativo");
  if (value.background !== undefined && !isAddonUrl(value.background)) errors.push("background: https, http local ou caminho relativo");
  if (value.theme !== undefined && !isKebab(value.theme)) errors.push("theme: o id de um tema, em kebab-case");
  if (value.icon !== undefined && !isAddonUrl(value.icon)) errors.push("icon: https, http local ou caminho relativo");
  if (value.folders !== undefined) validateFolders(value.folders, value.permissions, errors);
  if (value.access !== undefined) {
    if (!Array.isArray(value.access)) errors.push("access: uma lista de frases");
    else {
      if (value.access.length > MAX_ACCESS_LINES) errors.push(`access: no máximo ${MAX_ACCESS_LINES}`);
      value.access.forEach((line, index) => {
        if (!text(line, 160)) errors.push(`access[${index}]: texto de 1 a 160 letras`);
      });
    }
  }

  for (const field of ["shares", "listens"] as const) {
    const keys = value[field];
    if (keys === undefined) continue;
    if (!Array.isArray(keys)) {
      errors.push(`${field}: uma lista de chaves`);
      continue;
    }
    if (keys.length > MAX_SHARE_KEYS) errors.push(`${field}: no máximo ${MAX_SHARE_KEYS}`);
    keys.forEach((key, index) => {
      if (!isShareKey(key)) errors.push(`${field}[${index}]: minúsculas e números, separados por ponto ou hífen`);
    });
    if (new Set(keys).size !== keys.length) errors.push(`${field}: repetida`);
  }

  const permissions = value.permissions;
  if (!Array.isArray(permissions)) {
    errors.push("permissions: uma lista (pode ser vazia)");
  } else {
    permissions.forEach((permission, index) => {
      if (!isPermission(permission)) errors.push(`permissions[${index}]: "${String(permission)}" não existe`);
    });
    if (new Set(permissions).size !== permissions.length) errors.push("permissions: repetida");
  }

  const panels = value.panels;
  if (!Array.isArray(panels)) {
    errors.push("panels: uma lista (pode ser vazia)");
  } else {
    if (panels.length > MAX_PANELS) errors.push(`panels: no máximo ${MAX_PANELS}`);
    panels.forEach((panel, index) => validatePanel(panel, index, errors));
    const ids = panels.map((panel: unknown) => (isObject(panel) ? panel.id : undefined));
    if (new Set(ids).size !== ids.length) errors.push("panels: id repetido");
    // Painel sobre o jogo é justamente a permissão "overlay": quem não a pede não põe nada lá.
    if (panels.length > 0 && Array.isArray(permissions) && !permissions.includes("overlay")) {
      errors.push('permissions: quem tem painéis precisa pedir "overlay"');
    }
  }

  if (value.shortcuts !== undefined) {
    validateShortcuts(value.shortcuts, errors);
    // Ouvir uma tecla é a permissão "shortcuts": quem declara atalho precisa pedir.
    if (Array.isArray(value.shortcuts) && value.shortcuts.length > 0 && Array.isArray(permissions) && !permissions.includes("shortcuts")) {
      errors.push('permissions: quem declara atalhos precisa pedir "shortcuts"');
    }
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: value as unknown as Manifest };
}
