/**
 * As pastas que um addon declara (`folders` no manifesto) e as pastas comuns do jogo (`folders` no jogo.json). Quem
 * hospeda só lê ou grava ali, e só os nomes que casam com `match`. Formato em docs/manifesto.md.
 */

/** Uma pasta que o addon usa. `read` pede a permissão game.files; `write`, game.addonFiles. */
export interface AddonFolder {
  /** Único no addon, em kebab-case: é o que a página pede (`game.files.read { folder }`). */
  id: string;
  /** Começa por uma raiz (`{game}`, `%DOCUMENTS%`, `%LOCALAPPDATA%`, `%APPDATA%`, `%USERPROFILE%`); `*` vale um nível. */
  path: string;
  /** Expressão sobre o nome do arquivo: só o que casa é listado, lido ou gravado. */
  match: string;
  access: "read" | "write";
}

export const FOLDER_ROOTS = ["{game}", "%DOCUMENTS%", "%LOCALAPPDATA%", "%APPDATA%", "%USERPROFILE%"] as const;
export type FolderRoot = (typeof FOLDER_ROOTS)[number];

/** As raízes que o jogo.json pode usar nas pastas comuns do jogo. */
export const GAME_FOLDER_ROOTS = ["%PROGRAMFILES%", "%PROGRAMFILES(X86)%", "%LOCALAPPDATA%", "%APPDATA%", "%USERPROFILE%", "%DOCUMENTS%"] as const;

export const MAX_FOLDERS = 8;
export const MAX_FOLDER_PATH = 260;
export const MAX_FOLDER_MATCH = 200;

const FOLDER_KEYS = ["id", "path", "match", "access"];
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** Um pedaço do caminho: nome comum de pasta do Windows, `*` ou `..`. Nada de `:`, `\`, `?`, `"`, `<`, `>`, `|`. */
const SEGMENT = /^(\*|\.\.|[^\\/:*?"<>|]+)$/;

export interface FolderPath {
  root: string;
  segments: string[];
}

/**
 * Separa a raiz e os pedaços do caminho (com `/` ou `\`). Nulo se a raiz não estiver em `roots` ou algum pedaço for
 * estranho. `.` e pedaço vazio somem; `..` fica (o host resolve e confere).
 */
export function parseFolderPath(path: unknown, roots: readonly string[] = FOLDER_ROOTS): FolderPath | null {
  if (typeof path !== "string" || path.length === 0 || path.length > MAX_FOLDER_PATH) return null;
  const [root, ...rest] = path.split(/[\\/]/);
  if (!root || !roots.includes(root)) return null;
  const segments = rest.filter((segment) => segment !== "" && segment !== ".");
  if (!segments.every((segment) => SEGMENT.test(segment) && segment.trim() === segment)) return null;
  return { root, segments };
}

function validPattern(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_FOLDER_MATCH) return false;
  try {
    new RegExp(value);
    return true;
  } catch {
    return false;
  }
}

/** Confere `folders` do manifesto e se as permissões batem com o `access` de cada pasta. */
export function validateFolders(value: unknown, permissions: unknown, errors: string[]): void {
  if (!Array.isArray(value)) {
    errors.push("folders: uma lista de pastas");
    return;
  }
  if (value.length > MAX_FOLDERS) errors.push(`folders: no máximo ${MAX_FOLDERS}`);
  const ids = new Set<string>();
  const granted = Array.isArray(permissions) ? permissions : [];
  value.forEach((folder, index) => {
    const at = `folders[${index}].`;
    if (typeof folder !== "object" || folder === null || Array.isArray(folder)) {
      errors.push(`folders[${index}]: um objeto { id, path, match, access }`);
      return;
    }
    const entry = folder as Record<string, unknown>;
    for (const key of Object.keys(entry)) if (!FOLDER_KEYS.includes(key)) errors.push(`${at}${key}: campo desconhecido`);
    if (typeof entry.id !== "string" || !KEBAB.test(entry.id) || entry.id.length > 40) errors.push(`${at}id: kebab-case, até 40 letras`);
    else if (ids.has(entry.id)) errors.push(`${at}id: repetido`);
    else ids.add(entry.id);
    if (!parseFolderPath(entry.path)) errors.push(`${at}path: começa por ${FOLDER_ROOTS.join(", ")}; pastas separadas por /, * para um nível qualquer`);
    if (!validPattern(entry.match)) errors.push(`${at}match: expressão regular válida, até ${MAX_FOLDER_MATCH} letras`);
    if (entry.access !== "read" && entry.access !== "write") errors.push(`${at}access: "read" ou "write"`);
    else if (entry.access === "read" && !granted.includes("game.files")) errors.push(`${at}access: pasta de leitura pede a permissão "game.files"`);
    else if (entry.access === "write" && !granted.includes("game.addonFiles")) errors.push(`${at}access: pasta de escrita pede a permissão "game.addonFiles"`);
  });
}

/** Confere as pastas comuns do jogo (`folders` do jogo.json): até 8 caminhos com uma raiz de GAME_FOLDER_ROOTS. */
export function validateGameFolders(value: unknown, errors: string[]): void {
  if (!Array.isArray(value)) {
    errors.push("folders: uma lista de caminhos");
    return;
  }
  if (value.length > MAX_FOLDERS) errors.push(`folders: no máximo ${MAX_FOLDERS}`);
  value.forEach((path, index) => {
    const parsed = parseFolderPath(path, GAME_FOLDER_ROOTS);
    if (!parsed || parsed.segments.some((segment) => segment === "*" || segment === "..")) {
      errors.push(`folders[${index}]: começa por ${GAME_FOLDER_ROOTS.join(", ")}, sem * nem ..`);
    }
  });
}
