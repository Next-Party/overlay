/**
 * As escolhas do editor que valem para todos os painéis e ficam neste PC (no armazenamento do motor): encaixar na
 * grade ao arrastar e mostrar o botão do editor sobre o jogo. O layout de cada painel é do host; isto não.
 */
export interface Preferences {
  /** Arrastar encaixa na grade. */
  snap: boolean;
  /** O botão no topo da tela que abre o editor sem o atalho. */
  button: boolean;
  /** Onde o botão fica: frações da tela (0 a 1) do centro dele. Arrastar o botão muda. */
  buttonAt: { x: number; y: number };
}

const KEY = "overlay.preferencias";
const DEFAULTS: Preferences = { snap: false, button: true, buttonAt: { x: 0.5, y: 0 } };

const fraction = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;

export function readPreferences(): Preferences {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (typeof saved !== "object" || saved === null) return DEFAULTS;
    const values = saved as Record<string, unknown>;
    return {
      snap: typeof values.snap === "boolean" ? values.snap : DEFAULTS.snap,
      button: typeof values.button === "boolean" ? values.button : DEFAULTS.button,
      buttonAt:
        typeof values.buttonAt === "object" && values.buttonAt !== null && fraction((values.buttonAt as { x?: unknown }).x) && fraction((values.buttonAt as { y?: unknown }).y)
          ? { x: (values.buttonAt as { x: number }).x, y: (values.buttonAt as { y: number }).y }
          : DEFAULTS.buttonAt,
    };
  } catch {
    // Sem armazenamento (ou estragado): vale o padrão.
    return DEFAULTS;
  }
}

export function savePreferences(preferences: Preferences): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(preferences));
  } catch {
    // Sem armazenamento: vale só até fechar.
  }
}
