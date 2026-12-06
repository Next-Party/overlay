import { isKebab, type Validation } from "./manifesto.ts";

/** As variáveis de CSS de um tema, pelo nome com os dois traços. */
export type ThemeVariables = Record<string, string>;

/** O tema.json de cada pasta em temas/. */
export interface ThemeInfo {
  id: string;
  name: string;
  description: string;
}

/**
 * O que o motor usa para desenhar a moldura dos painéis, o editor e o cartão de opções. Todo tema define todas:
 * assim nenhum código do motor ou do kit precisa de cor própria.
 */
export const THEME_VARIABLES = {
  "--overlay-font": "a família da fonte",
  "--overlay-letter-spacing": "o espaço entre letras",
  "--overlay-text": "o texto comum",
  "--overlay-text-strong": "títulos e o que pede atenção",
  "--overlay-text-muted": "texto secundário",
  "--overlay-panel-bg": "o fundo do painel (a opacidade de cada um é misturada a ela)",
  "--overlay-surface": "o fundo da lista e do cartão de opções do editor",
  "--overlay-surface-raised": "campos e botões sobre a superfície",
  "--overlay-line": "bordas finas",
  "--overlay-line-strong": "bordas que separam blocos",
  "--overlay-radius": "o arredondado dos cantos",
  "--overlay-glass-blur": "o desfoque do que está atrás do painel",
  "--overlay-glass-saturate": "a saturação do que está atrás do painel",
  "--overlay-shadow": "a sombra do painel",
  "--overlay-title-bg": "o fundo da barra de título",
  "--overlay-title-text": "o texto da barra de título",
  "--overlay-accent": "a cor de destaque",
  "--overlay-accent-strong": "o destaque de botões e seleção",
  "--overlay-on-accent": "o texto sobre o destaque",
  "--overlay-notch-width": "a largura do traço de cor no canto do painel (0 tira o traço)",
  "--overlay-notch-color": "a cor desse traço",
  "--overlay-edit-outline": "a borda tracejada dos painéis no editor",
  "--overlay-edit-backdrop": "o véu escuro por trás do editor",
  "--overlay-edit-grid": "as linhas da grade do editor",
  "--overlay-preview-bg": "o fundo da prévia no cartão de opções",
  "--overlay-success": "estado bom",
  "--overlay-warning": "aviso",
  "--overlay-danger": "perigo",
} as const;

export const REQUIRED_THEME_VARIABLES = Object.keys(THEME_VARIABLES);

const NAME = /^--[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Valor que um tema pode dar. Tema só pinta: nada de url() ou @import, que fariam o PC de quem usa buscar algo fora,
 * nem chaves ou escapes, que abririam outra regra de CSS.
 */
export function isThemeValue(value: string): boolean {
  if (value.length === 0 || value.length > 300) return false;
  if (/[{}<>\\;]/.test(value)) return false;
  return !/url\s*\(|image-set\s*\(|@import|expression\s*\(|javascript:/i.test(value);
}

/**
 * Lê o tema.css: um bloco `:root { ... }` só com variáveis. Qualquer outra regra é erro, para o tema não mexer no
 * layout do motor nem dos painéis.
 */
export function parseThemeCss(css: string): Validation<ThemeVariables> {
  const errors: string[] = [];
  const code = css.replace(/\/\*[\s\S]*?\*\//g, "").trim();
  const match = /^:root\s*\{([^{}]*)\}$/.exec(code);
  if (!match) return { ok: false, errors: ["tema.css: precisa ser um bloco :root { ... } só com variáveis"] };
  const variables: ThemeVariables = {};
  for (const raw of match[1]!.split(";")) {
    const declaration = raw.trim();
    if (!declaration) continue;
    const colon = declaration.indexOf(":");
    const name = colon > 0 ? declaration.slice(0, colon).trim() : declaration;
    const value = colon > 0 ? declaration.slice(colon + 1).trim().replace(/\s+/g, " ") : "";
    if (!NAME.test(name)) {
      errors.push(`tema.css: "${name}" não é variável (--nome-em-kebab)`);
      continue;
    }
    if (!isThemeValue(value)) {
      errors.push(`tema.css: valor recusado em ${name}`);
      continue;
    }
    if (Object.hasOwn(variables, name)) errors.push(`tema.css: ${name} repetida`);
    variables[name] = value;
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: variables };
}

/** Confere o tema.json e o tema.css de uma pasta: o id é o nome da pasta, e as variáveis do motor estão todas lá. */
export function validateTheme(folder: string, info: unknown, css: string): Validation<{ info: ThemeInfo; variables: ThemeVariables }> {
  const errors: string[] = [];
  const object = typeof info === "object" && info !== null && !Array.isArray(info) ? (info as Record<string, unknown>) : null;
  if (!object) {
    errors.push("tema.json: precisa ser um objeto");
  } else {
    for (const key of Object.keys(object)) if (!["id", "name", "description"].includes(key)) errors.push(`tema.json: ${key}: campo desconhecido`);
    if (!isKebab(object.id) || object.id !== folder) errors.push(`tema.json: id precisa ser "${folder}", o nome da pasta`);
    if (typeof object.name !== "string" || !object.name.trim() || object.name.length > 40) errors.push("tema.json: name de 1 a 40 letras");
    if (typeof object.description !== "string" || !object.description.trim() || object.description.length > 200) {
      errors.push("tema.json: description de 1 a 200 letras");
    }
  }
  const parsed = parseThemeCss(css);
  if (!parsed.ok) errors.push(...parsed.errors);
  else for (const name of REQUIRED_THEME_VARIABLES) if (!Object.hasOwn(parsed.value, name)) errors.push(`tema.css: falta ${name}`);
  if (errors.length > 0 || !parsed.ok) return { ok: false, errors };
  return { ok: true, value: { info: object as unknown as ThemeInfo, variables: parsed.value } };
}

/** Só as variáveis válidas passam: é o que motor e painel aplicam no documento deles. */
export function cleanThemeVariables(value: unknown): ThemeVariables {
  const variables: ThemeVariables = {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) return variables;
  for (const [name, raw] of Object.entries(value)) {
    if (NAME.test(name) && typeof raw === "string" && isThemeValue(raw)) variables[name] = raw;
  }
  return variables;
}

/**
 * Aplica o tema no elemento (em geral o `<html>`) e tira as variáveis do tema anterior. Devolve os nomes aplicados,
 * para a próxima troca saber o que tirar.
 */
export function applyThemeVariables(element: HTMLElement, variables: ThemeVariables, previous: Iterable<string> = []): string[] {
  const clean = cleanThemeVariables(variables);
  for (const name of previous) if (!Object.hasOwn(clean, name)) element.style.removeProperty(name);
  for (const [name, value] of Object.entries(clean)) element.style.setProperty(name, value);
  return Object.keys(clean);
}
