import { isKebab, type Validation } from "./manifesto.ts";
import { validateGameFolders } from "./pastas.ts";

/**
 * O `jogo.json` na raiz do site de addons de um jogo: o jogo se descreve, e quem hospeda (site e app) não precisa de
 * versão nova para um jogo ou addon novo. Formato em docs/jogo.md.
 */
export interface GameInfo {
  /** O slug do módulo em quem hospeda (ex.: "poe2"). Todo addon do jogo tem id "{module}-…". */
  module: string;
  /** O jogo, igual ao `game` dos manifestos (ex.: "path-of-exile-2"). */
  game: string;
  name: string;
  /** Como achar a janela do jogo: expressões sobre o executável (em minúsculas) e, se preciso, o título. */
  windows: GameWindowRule[];
  /** Os ids dos addons, na ordem da lista. Cada um em `{id}/manifest.json`, ao lado do jogo.json. */
  addons: string[];
  /** Onde ver o código de cada addon; `{id}` vira o id. */
  code?: string;
  /** O aviso legal do jogo, para o rodapé. */
  notice?: string;
  /** Onde a pasta do jogo costuma ficar (`%PROGRAMFILES(X86)%/World of Warcraft/_retail_`): o `{game}` das pastas dos addons. */
  folders?: string[];
}

export interface GameWindowRule {
  exe: string;
  title?: string;
}

export const MAX_GAME_WINDOW_RULES = 8;
export const MAX_GAME_ADDONS = 64;
/** Expressão longa demais vira risco de travar quem confere cada janela. */
export const MAX_GAME_PATTERN = 200;

const GAME_KEYS = ["module", "game", "name", "windows", "addons", "code", "notice", "folders"];
const RULE_KEYS = ["exe", "title"];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pattern(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_GAME_PATTERN) return false;
  try {
    new RegExp(value);
    return true;
  } catch {
    return false;
  }
}

export function validateGame(value: unknown): Validation<GameInfo> {
  const errors: string[] = [];
  if (!isObject(value)) return { ok: false, errors: ["o jogo.json precisa ser um objeto"] };
  for (const key of Object.keys(value)) if (!GAME_KEYS.includes(key)) errors.push(`${key}: campo desconhecido`);
  if (!isKebab(value.module, 40)) errors.push("module: kebab-case, até 40 letras");
  if (!isKebab(value.game)) errors.push("game: kebab-case, igual ao game dos manifestos");
  if (typeof value.name !== "string" || !value.name.trim() || value.name.length > 60) errors.push("name: texto de 1 a 60 letras");

  if (!Array.isArray(value.windows) || value.windows.length === 0) errors.push("windows: ao menos uma regra");
  else {
    if (value.windows.length > MAX_GAME_WINDOW_RULES) errors.push(`windows: no máximo ${MAX_GAME_WINDOW_RULES}`);
    value.windows.forEach((rule, index) => {
      if (!isObject(rule)) {
        errors.push(`windows[${index}]: um objeto { exe, title? }`);
        return;
      }
      for (const key of Object.keys(rule)) if (!RULE_KEYS.includes(key)) errors.push(`windows[${index}].${key}: campo desconhecido`);
      if (!pattern(rule.exe)) errors.push(`windows[${index}].exe: expressão regular válida, até ${MAX_GAME_PATTERN} letras`);
      if (rule.title !== undefined && !pattern(rule.title)) errors.push(`windows[${index}].title: expressão regular válida, até ${MAX_GAME_PATTERN} letras`);
    });
  }

  if (!Array.isArray(value.addons)) errors.push("addons: uma lista de ids (pode ser vazia)");
  else {
    if (value.addons.length > MAX_GAME_ADDONS) errors.push(`addons: no máximo ${MAX_GAME_ADDONS}`);
    value.addons.forEach((id, index) => {
      if (!isKebab(id) || typeof value.module !== "string" || !id.startsWith(`${value.module}-`)) errors.push(`addons[${index}]: kebab-case começando por "${String(value.module)}-"`);
    });
    if (new Set(value.addons).size !== value.addons.length) errors.push("addons: id repetido");
  }

  if (value.code !== undefined) {
    let ok = false;
    if (typeof value.code === "string" && value.code.includes("{id}")) {
      try {
        ok = new URL(value.code.replace("{id}", "x")).protocol === "https:";
      } catch {
        ok = false;
      }
    }
    if (!ok) errors.push('code: endereço https com "{id}"');
  }
  if (value.folders !== undefined) validateGameFolders(value.folders, errors);
  if (value.notice !== undefined && (typeof value.notice !== "string" || !value.notice.trim() || value.notice.length > 300)) errors.push("notice: texto de 1 a 300 letras");

  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: value as unknown as GameInfo };
}
