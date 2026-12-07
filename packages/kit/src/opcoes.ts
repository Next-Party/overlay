/**
 * As opções de um painel que o próprio addon declara no manifesto (`panels[].settings`). O motor as mostra no cartão de
 * opções do painel, ao lado da prévia, guarda o que a pessoa escolheu no layout e entrega os valores ao painel no
 * `PanelState.options`. Assim a configuração do que aparece sobre o jogo fica no cartão, e não espalhada pelo host.
 */

export type OptionValue = boolean | number | string;

interface SettingBase {
  /** Único no painel, em kebab-case. */
  id: string;
  /** O nome da opção no cartão (até 40 letras). */
  label: string;
  /** Uma linha de explicação, opcional (até 120). */
  hint?: string;
}

export type PanelSetting =
  | (SettingBase & { type: "toggle"; default: boolean })
  | (SettingBase & { type: "choice"; default: string; options: { value: string; label: string }[] })
  | (SettingBase & { type: "range"; default: number; min: number; max: number; step?: number; unit?: string });

/** Opções demais num painel viram um formulário: o que é grande vai para a interface do addon. */
export const MAX_SETTINGS = 12;
export const MAX_CHOICES = 8;

const SETTING_KEYS = { toggle: ["id", "label", "hint", "type", "default"], choice: ["id", "label", "hint", "type", "default", "options"], range: ["id", "label", "hint", "type", "default", "min", "max", "step", "unit"] } as const;
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** Confere a lista `settings` de um painel; os erros dizem o campo, como o resto do manifesto. */
export function validateSettings(value: unknown, path: string, errors: string[]): void {
  if (!Array.isArray(value)) {
    errors.push(`${path}: uma lista`);
    return;
  }
  if (value.length > MAX_SETTINGS) errors.push(`${path}: no máximo ${MAX_SETTINGS}`);
  const ids = new Set<string>();
  value.forEach((setting: unknown, index) => {
    const at = `${path}[${index}].`;
    if (!isObject(setting)) {
      errors.push(`${path}[${index}]: precisa ser um objeto`);
      return;
    }
    const type = setting.type;
    if (type !== "toggle" && type !== "choice" && type !== "range") {
      errors.push(`${at}type: "toggle", "choice" ou "range"`);
      return;
    }
    for (const key of Object.keys(setting)) if (!(SETTING_KEYS[type] as readonly string[]).includes(key)) errors.push(`${at}${key}: campo desconhecido`);
    if (typeof setting.id !== "string" || !KEBAB.test(setting.id) || setting.id.length > 40) errors.push(`${at}id: kebab-case, até 40 letras`);
    else if (ids.has(setting.id)) errors.push(`${at}id: repetido`);
    else ids.add(setting.id);
    if (!text(setting.label, 40)) errors.push(`${at}label: texto de 1 a 40 letras`);
    if (setting.hint !== undefined && !text(setting.hint, 120)) errors.push(`${at}hint: texto de 1 a 120 letras`);
    if (type === "toggle" && typeof setting.default !== "boolean") errors.push(`${at}default: true ou false`);
    if (type === "choice") {
      const options = setting.options;
      if (!Array.isArray(options) || options.length < 2 || options.length > MAX_CHOICES) {
        errors.push(`${at}options: de 2 a ${MAX_CHOICES} escolhas`);
      } else {
        const values = options.map((option: unknown) => (isObject(option) ? option.value : undefined));
        if (!options.every((option: unknown) => isObject(option) && text(option.value, 40) && text(option.label, 30) && Object.keys(option).every((key) => key === "value" || key === "label"))) {
          errors.push(`${at}options: cada uma { value, label } (até 40 e 30 letras)`);
        } else if (new Set(values).size !== values.length) {
          errors.push(`${at}options: valor repetido`);
        } else if (!values.includes(setting.default)) {
          errors.push(`${at}default: um dos valores de options`);
        }
      }
    }
    if (type === "range") {
      const { min, max, step } = setting;
      if (!finite(min) || !finite(max) || min >= max) errors.push(`${at}min/max: números com min < max`);
      else if (!finite(setting.default) || setting.default < min || setting.default > max) errors.push(`${at}default: entre min e max`);
      if (step !== undefined && (!finite(step) || step <= 0)) errors.push(`${at}step: número maior que zero`);
      if (setting.unit !== undefined && !text(setting.unit, 8)) errors.push(`${at}unit: até 8 letras`);
    }
  });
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
  }
}

/** Todas as opções do painel com o valor que vale: o que o painel recebe no `PanelState.options`. */
export function panelOptions(settings: readonly PanelSetting[] | undefined, saved: Record<string, unknown> | undefined): Record<string, OptionValue> {
  const values: Record<string, OptionValue> = {};
  for (const setting of settings ?? []) values[setting.id] = optionValue(setting, saved?.[setting.id]);
  return values;
}

/** Lê do layout guardado só valores simples, poucos e com nome curto: o layout estragado não derruba o motor. */
export function readSavedOptions(value: unknown): Record<string, OptionValue> | undefined {
  if (!isObject(value)) return undefined;
  const options: Record<string, OptionValue> = {};
  for (const [key, item] of Object.entries(value).slice(0, MAX_SETTINGS * 2)) {
    if (key.length > 40) continue;
    if (typeof item === "boolean" || finite(item) || (typeof item === "string" && item.length <= 40)) options[key] = item;
  }
  return Object.keys(options).length > 0 ? options : undefined;
}
