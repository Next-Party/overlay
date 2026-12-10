/**
 * As opções de um painel que o próprio addon declara no manifesto (`panels[].settings`). O motor as mostra no cartão de
 * opções do painel, ao lado da prévia, guarda o que a pessoa escolheu no layout e entrega os valores ao painel no
 * `PanelState.options`.
 *
 * O cartão é só do conteúdo: o que o painel mostra e como (colunas, linhas, ordem, cores). Mostrar, travar, recolher,
 * lugar e tamanho são do motor e ficam nos ícones e nas alças do painel; a opacidade e o fundo, na seção "Painel" que o
 * motor põe no fim de todo cartão.
 *
 * Painel com muita opção as divide em abas (`tab`) e seções (`section`); a opção que só faz sentido com outra ligada
 * declara `showIf` e aparece recuada, embaixo dela.
 */

export type OptionValue = boolean | number | string | string[];

/** Mostra a opção só quando outra, declarada antes no mesmo painel, tem este valor (na `multi`: inclui o valor). */
export interface ShowIf {
  id: string;
  value: boolean | string;
}

interface SettingBase {
  /** Único no painel, em kebab-case. */
  id: string;
  /** O nome da opção no cartão (até 40 letras). */
  label: string;
  /** Uma linha de explicação, opcional (até 160). */
  hint?: string;
  /** A aba da opção (até 20 letras). Num painel com abas, toda opção diz a sua; a ordem das abas é a da 1ª opção de cada. */
  tab?: string;
  /** Abre uma seção com este título antes da opção (até 30 letras). */
  section?: string;
  showIf?: ShowIf;
}

/** Uma escolha de `choice` ou `multi`. */
export interface SettingChoice {
  value: string;
  label: string;
  /** Explicação da escolha, no balão (até 120). */
  hint?: string;
}

export type PanelSetting =
  | (SettingBase & { type: "toggle"; default: boolean })
  | (SettingBase & { type: "choice"; default: string; options: SettingChoice[] })
  | (SettingBase & { type: "range"; default: number; min: number; max: number; step?: number; unit?: string; maxLabel?: string })
  /** Várias escolhas (as colunas de uma tabela). `max` limita quantas; `ordered` numera na ordem em que foram marcadas. */
  | (SettingBase & { type: "multi"; default: string[]; options: SettingChoice[]; max?: number; ordered?: boolean })
  | (SettingBase & { type: "color"; default: string });

export type SettingType = PanelSetting["type"];

/** Num painel sem abas, até 12 opções; com abas, até 12 por aba e 6 abas. O que é maior vai para a interface do addon. */
export const MAX_SETTINGS = 12;
export const MAX_TABS = 6;
export const MAX_CHOICES = 8;
export const MAX_MULTI_CHOICES = 24;

const BASE_KEYS = ["id", "label", "hint", "type", "default", "tab", "section", "showIf"] as const;
const SETTING_KEYS: Record<SettingType, readonly string[]> = {
  toggle: BASE_KEYS,
  choice: [...BASE_KEYS, "options"],
  range: [...BASE_KEYS, "min", "max", "step", "unit", "maxLabel"],
  multi: [...BASE_KEYS, "options", "max", "ordered"],
  color: BASE_KEYS,
};
const TYPES = Object.keys(SETTING_KEYS) as SettingType[];
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const COLOR = /^#[0-9a-f]{6}$/i;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isType = (value: unknown): value is SettingType => typeof value === "string" && (TYPES as string[]).includes(value);

/** Confere as escolhas de `choice` e `multi`; devolve os valores, ou nada se a lista não serve. */
function checkChoices(options: unknown, min: number, max: number, at: string, errors: string[]): string[] | null {
  if (!Array.isArray(options) || options.length < min || options.length > max) {
    errors.push(`${at}options: de ${min} a ${max} escolhas`);
    return null;
  }
  const valid = options.every(
    (option: unknown) =>
      isObject(option) &&
      text(option.value, 40) &&
      text(option.label, 30) &&
      (option.hint === undefined || text(option.hint, 120)) &&
      Object.keys(option).every((key) => key === "value" || key === "label" || key === "hint"),
  );
  if (!valid) {
    errors.push(`${at}options: cada uma { value, label, hint? } (até 40, 30 e 120 letras)`);
    return null;
  }
  const values = options.map((option) => (option as SettingChoice).value);
  if (new Set(values).size !== values.length) {
    errors.push(`${at}options: valor repetido`);
    return null;
  }
  return values;
}

/** Confere a lista `settings` de um painel; os erros dizem o campo, como o resto do manifesto. */
export function validateSettings(value: unknown, path: string, errors: string[]): void {
  if (!Array.isArray(value)) {
    errors.push(`${path}: uma lista`);
    return;
  }
  const seen = new Map<string, Record<string, unknown>>();
  const perTab = new Map<string, number>();
  let tabbed = 0;
  value.forEach((setting: unknown, index) => {
    const at = `${path}[${index}].`;
    if (!isObject(setting)) {
      errors.push(`${path}[${index}]: precisa ser um objeto`);
      return;
    }
    const type = setting.type;
    if (!isType(type)) {
      errors.push(`${at}type: ${TYPES.map((name) => `"${name}"`).join(", ")}`);
      return;
    }
    for (const key of Object.keys(setting)) if (!SETTING_KEYS[type].includes(key)) errors.push(`${at}${key}: campo desconhecido`);
    if (typeof setting.id !== "string" || !KEBAB.test(setting.id) || setting.id.length > 40) errors.push(`${at}id: kebab-case, até 40 letras`);
    else if (seen.has(setting.id)) errors.push(`${at}id: repetido`);
    if (!text(setting.label, 40)) errors.push(`${at}label: texto de 1 a 40 letras`);
    if (setting.hint !== undefined && !text(setting.hint, 160)) errors.push(`${at}hint: texto de 1 a 160 letras`);
    if (setting.section !== undefined && !text(setting.section, 30)) errors.push(`${at}section: texto de 1 a 30 letras`);
    if (setting.tab !== undefined && !text(setting.tab, 20)) errors.push(`${at}tab: texto de 1 a 20 letras`);
    const tab = typeof setting.tab === "string" ? setting.tab : "";
    if (tab) tabbed += 1;
    perTab.set(tab, (perTab.get(tab) ?? 0) + 1);

    if (type === "toggle" && typeof setting.default !== "boolean") errors.push(`${at}default: true ou false`);
    if (type === "choice") {
      const values = checkChoices(setting.options, 2, MAX_CHOICES, at, errors);
      if (values && !values.includes(setting.default as string)) errors.push(`${at}default: um dos valores de options`);
    }
    if (type === "multi") {
      const values = checkChoices(setting.options, 1, MAX_MULTI_CHOICES, at, errors);
      const max = setting.max;
      if (max !== undefined && (!Number.isInteger(max) || (max as number) < 1 || (values !== null && (max as number) > values.length))) {
        errors.push(`${at}max: inteiro de 1 até o número de escolhas`);
      }
      if (setting.ordered !== undefined && typeof setting.ordered !== "boolean") errors.push(`${at}ordered: true ou false`);
      const chosen = setting.default;
      if (!Array.isArray(chosen) || !chosen.every((item) => typeof item === "string") || new Set(chosen).size !== chosen.length) {
        errors.push(`${at}default: lista de valores de options, sem repetir`);
      } else if (values && (!chosen.every((item) => values.includes(item)) || (typeof max === "number" && chosen.length > max))) {
        errors.push(`${at}default: só valores de options, no máximo max`);
      }
    }
    if (type === "range") {
      const { min, max, step } = setting;
      if (!finite(min) || !finite(max) || min >= max) errors.push(`${at}min/max: números com min < max`);
      else if (!finite(setting.default) || setting.default < min || setting.default > max) errors.push(`${at}default: entre min e max`);
      if (step !== undefined && (!finite(step) || step <= 0)) errors.push(`${at}step: número maior que zero`);
      if (setting.unit !== undefined && !text(setting.unit, 8)) errors.push(`${at}unit: até 8 letras`);
      if (setting.maxLabel !== undefined && !text(setting.maxLabel, 12)) errors.push(`${at}maxLabel: até 12 letras`);
    }
    if (type === "color" && (typeof setting.default !== "string" || !COLOR.test(setting.default))) errors.push(`${at}default: cor #rrggbb`);

    if (setting.showIf !== undefined) {
      const rule = setting.showIf;
      const target = isObject(rule) && typeof rule.id === "string" ? seen.get(rule.id) : undefined;
      if (!isObject(rule) || Object.keys(rule).some((key) => key !== "id" && key !== "value")) errors.push(`${at}showIf: { id, value }`);
      else if (!target) errors.push(`${at}showIf.id: uma opção declarada antes neste painel`);
      else if (target.type === "toggle" ? typeof rule.value !== "boolean" : target.type === "choice" || target.type === "multi" ? typeof rule.value !== "string" : true) {
        errors.push(`${at}showIf.value: true/false para toggle, um valor de options para choice e multi`);
      }
    }
    if (typeof setting.id === "string" && !seen.has(setting.id)) seen.set(setting.id, setting);
  });
  const tabs = [...perTab.keys()].filter(Boolean);
  if (tabbed > 0 && tabbed < value.length) errors.push(`${path}: com abas, toda opção diz a sua (tab)`);
  if (tabs.length > MAX_TABS) errors.push(`${path}: no máximo ${MAX_TABS} abas`);
  for (const [tab, count] of perTab) if (count > MAX_SETTINGS) errors.push(tab ? `${path}: no máximo ${MAX_SETTINGS} opções na aba "${tab}"` : `${path}: no máximo ${MAX_SETTINGS}`);
}

/** O valor que vale para a opção: o escolhido, se ainda serve, ou o padrão do manifesto. */
export function optionValue(setting: PanelSetting, saved: unknown): OptionValue {
  switch (setting.type) {
    case "toggle":
      return typeof saved === "boolean" ? saved : setting.default;
    case "choice":
      return typeof saved === "string" && setting.options.some((option) => option.value === saved) ? saved : setting.default;
    case "range":
      return finite(saved) ? Math.min(setting.max, Math.max(setting.min, saved)) : setting.default;
    case "multi": {
      if (!Array.isArray(saved)) return setting.default;
      const known = new Set(setting.options.map((option) => option.value));
      const kept = [...new Set(saved.filter((item): item is string => typeof item === "string" && known.has(item)))];
      return setting.max === undefined ? kept : kept.slice(0, setting.max);
    }
    case "color":
      return typeof saved === "string" && COLOR.test(saved) ? saved.toLowerCase() : setting.default;
  }
}

/** Todas as opções do painel com o valor que vale: o que o painel recebe no `PanelState.options`. */
export function panelOptions(settings: readonly PanelSetting[] | undefined, saved: Record<string, unknown> | undefined): Record<string, OptionValue> {
  const values: Record<string, OptionValue> = {};
  for (const setting of settings ?? []) values[setting.id] = optionValue(setting, saved?.[setting.id]);
  return values;
}

/** A opção aparece? Só quando a de que ela depende (e as de que essa depende) tem o valor pedido. */
export function settingShown(setting: PanelSetting, settings: readonly PanelSetting[], values: Record<string, OptionValue>, depth = 0): boolean {
  const rule = setting.showIf;
  if (!rule) return true;
  const parent = settings.find((item) => item.id === rule.id);
  if (!parent || depth > settings.length || !settingShown(parent, settings, values, depth + 1)) return false;
  const value = values[rule.id];
  return Array.isArray(value) ? value.includes(String(rule.value)) : value === rule.value;
}

/** Quantos níveis a opção fica recuada no cartão (quantas dependências até uma opção solta). */
export function settingDepth(setting: PanelSetting, settings: readonly PanelSetting[]): number {
  let depth = 0;
  let current: PanelSetting | undefined = setting;
  while (current?.showIf && depth < settings.length) {
    const parentId: string = current.showIf.id;
    current = settings.find((item) => item.id === parentId);
    depth += 1;
  }
  return depth;
}

/** As abas do painel, na ordem da primeira opção de cada; sem abas, uma lista vazia. */
export function settingTabs(settings: readonly PanelSetting[] | undefined): string[] {
  return [...new Set((settings ?? []).map((setting) => setting.tab).filter((tab): tab is string => Boolean(tab)))];
}

/** Lê do layout guardado só valores simples, poucos e com nome curto: o layout estragado não derruba o motor. */
export function readSavedOptions(value: unknown): Record<string, OptionValue> | undefined {
  if (!isObject(value)) return undefined;
  const options: Record<string, OptionValue> = {};
  for (const [key, item] of Object.entries(value).slice(0, MAX_SETTINGS * MAX_TABS * 2)) {
    if (key.length > 40) continue;
    if (typeof item === "boolean" || finite(item) || (typeof item === "string" && item.length <= 40)) options[key] = item;
    else if (Array.isArray(item) && item.length <= MAX_MULTI_CHOICES && item.every((entry) => typeof entry === "string" && entry.length <= 40)) options[key] = [...(item as string[])];
  }
  return Object.keys(options).length > 0 ? options : undefined;
}
