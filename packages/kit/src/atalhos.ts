/**
 * Os atalhos de teclado que o addon declara no manifesto (`shortcuts`). Quem hospeda mostra cada um onde a pessoa
 * configura os atalhos (com o nome e a tecla padrão daqui), guarda a tecla escolhida e avisa o addon a cada aperto,
 * pelo pedido `shortcuts.listen` com o `id`. Assim um addon novo ganha atalho só com o manifesto, sem mudar o host.
 */

/** O nome do atalho, num idioma só ou por idioma (o `pt-BR` é obrigatório; os outros valem quando a pessoa usa). */
export type ShortcutLabel = string | ({ "pt-BR": string } & Partial<Record<string, string>>);

export interface AddonShortcut {
  /** Único no addon, em kebab-case. */
  id: string;
  label: ShortcutLabel;
  /** A tecla padrão, no formato da página: `Ctrl+Alt+KeyR` (modificadores e o `code` do teclado). */
  default: string;
}

/** Atalhos demais viram teclas roubadas do jogo; o host também tem um teto de atalhos ao mesmo tempo. */
export const MAX_SHORTCUTS = 6;

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MODIFIER = /^(Ctrl|Alt|Shift|Meta)$/;
const KEY = /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|F([1-9]|1[0-9]|2[0-4])|Space|PageUp|PageDown|Home|End|Insert|Delete|Arrow(Up|Down|Left|Right))$/;
const LOCALE = /^[a-z]{2}(-[A-Z]{2})?$/;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= max;

/**
 * Uma tecla de atalho no formato da página. Tecla comum precisa de Ctrl, Alt ou Meta: sozinha (ou só com Shift), ela
 * deixaria de funcionar no PC inteiro enquanto o jogo estiver aberto. As F1 a F24 podem ir sozinhas.
 */
export function isShortcutKey(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 40) return false;
  const parts = value.split("+");
  const key = parts.pop() ?? "";
  if (!KEY.test(key) || !parts.every((part) => MODIFIER.test(part)) || new Set(parts).size !== parts.length) return false;
  return /^F\d+$/.test(key) || parts.some((part) => part !== "Shift");
}

/** O nome no idioma da pessoa, ou o em português. */
export function shortcutLabel(label: ShortcutLabel, locale: string): string {
  return typeof label === "string" ? label : (label[locale] ?? label["pt-BR"]);
}

/** Confere a lista `shortcuts` do manifesto; os erros dizem o campo, como o resto do manifesto. */
export function validateShortcuts(value: unknown, errors: string[]): void {
  if (!Array.isArray(value)) {
    errors.push("shortcuts: uma lista");
    return;
  }
  if (value.length > MAX_SHORTCUTS) errors.push(`shortcuts: no máximo ${MAX_SHORTCUTS}`);
  const ids = new Set<string>();
  value.forEach((shortcut: unknown, index) => {
    const at = `shortcuts[${index}].`;
    if (!isObject(shortcut)) {
      errors.push(`shortcuts[${index}]: precisa ser um objeto`);
      return;
    }
    for (const key of Object.keys(shortcut)) if (!["id", "label", "default"].includes(key)) errors.push(`${at}${key}: campo desconhecido`);
    if (typeof shortcut.id !== "string" || !KEBAB.test(shortcut.id) || shortcut.id.length > 40) errors.push(`${at}id: kebab-case, até 40 letras`);
    else if (ids.has(shortcut.id)) errors.push(`${at}id: repetido`);
    else ids.add(shortcut.id);
    const label = shortcut.label;
    const labelOk = text(label, 60) || (isObject(label) && text(label["pt-BR"], 60) && Object.entries(label).every(([locale, name]) => LOCALE.test(locale) && text(name, 60)));
    if (!labelOk) errors.push(`${at}label: texto de 1 a 60 letras, ou { "pt-BR": "…", "en": "…" }`);
    if (!isShortcutKey(shortcut.default)) errors.push(`${at}default: tecla como "Ctrl+Alt+KeyR" (com Ctrl, Alt ou Meta, ou uma F1–F24)`);
  });
}
