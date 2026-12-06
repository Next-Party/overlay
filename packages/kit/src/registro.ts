import { isKebab, type Validation } from "./manifesto.ts";
import { type ThemeVariables, validateTheme } from "./tema.ts";

/**
 * O índice que a CI publica: os temas e os conjuntos de addons aprovados. Quem hospeda lê este arquivo para listar o
 * que instalar; o que não passou pela revisão do PR não entra.
 */
export interface Registry {
  version: 1;
  /** O commit deste repositório de que o índice saiu (a CI preenche). */
  commit: string | null;
  themes: RegistryTheme[];
  sets: AddonSet[];
}

export interface RegistryTheme {
  id: string;
  name: string;
  description: string;
  /** O caminho do tema.css ao lado do registro.json. */
  css: string;
  variables: ThemeVariables;
}

/** Uma entrada de conjuntos/<id>.json: um conjunto de addons de um repositório público, preso a um commit. */
export interface AddonSet {
  id: string;
  name: string;
  game: string;
  description: string;
  /** O repositório público com o código dos addons. */
  repository: string;
  /** O commit revisado: o que roda é o que saiu dele. */
  commit: string;
  /** O índice do conjunto (a lista dos manifestos dos addons), publicado pela CI dele a partir desse commit. */
  index: string;
}

const SET_KEYS = ["id", "name", "game", "description", "repository", "commit", "index"];

function https(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function validateAddonSet(file: string, value: unknown): Validation<AddonSet> {
  const errors: string[] = [];
  const id = file.replace(/\.json$/, "");
  if (typeof value !== "object" || value === null || Array.isArray(value)) return { ok: false, errors: [`${file}: precisa ser um objeto`] };
  const set = value as Record<string, unknown>;
  for (const key of Object.keys(set)) if (!SET_KEYS.includes(key)) errors.push(`${file}: ${key}: campo desconhecido`);
  if (!isKebab(set.id) || set.id !== id) errors.push(`${file}: id precisa ser "${id}", o nome do arquivo`);
  if (typeof set.name !== "string" || !set.name.trim() || set.name.length > 60) errors.push(`${file}: name de 1 a 60 letras`);
  if (!isKebab(set.game)) errors.push(`${file}: game em kebab-case`);
  if (typeof set.description !== "string" || !set.description.trim() || set.description.length > 300) errors.push(`${file}: description de 1 a 300 letras`);
  if (!https(set.repository)) errors.push(`${file}: repository precisa ser https`);
  if (typeof set.commit !== "string" || !/^[0-9a-f]{40}$/.test(set.commit)) errors.push(`${file}: commit com os 40 caracteres do hash`);
  if (!https(set.index)) errors.push(`${file}: index precisa ser https`);
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: set as unknown as AddonSet };
}

export interface RegistryInput {
  themes: { folder: string; json: unknown; css: string }[];
  sets: { file: string; json: unknown }[];
  commit?: string | null;
}

/** Monta o índice; um tema ou conjunto com erro derruba tudo, para a CI não publicar meia lista. */
export function buildRegistry(input: RegistryInput): Validation<Registry> {
  const errors: string[] = [];
  const themes: RegistryTheme[] = [];
  for (const { folder, json, css } of input.themes) {
    const result = validateTheme(folder, json, css);
    if (!result.ok) errors.push(...result.errors.map((error) => `temas/${folder}: ${error}`));
    else themes.push({ ...result.value.info, css: `temas/${folder}/tema.css`, variables: result.value.variables });
  }
  const sets: AddonSet[] = [];
  for (const { file, json } of input.sets) {
    const result = validateAddonSet(file, json);
    if (!result.ok) errors.push(...result.errors.map((error) => `conjuntos/${error}`));
    else sets.push(result.value);
  }
  if (errors.length > 0) return { ok: false, errors };
  // Em ordem de id: o mesmo commit dá sempre o mesmo arquivo.
  const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return { ok: true, value: { version: 1, commit: input.commit ?? null, themes: themes.sort(byId), sets: sets.sort(byId) } };
}
