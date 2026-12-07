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
  /** Onde os controles do editor ficam: frações do espaço livre (0 a 1) do canto de cima à esquerda; null = à direita. */
  listAt: { x: number; y: number } | null;
}

const KEY = "overlay.preferencias";
const DEFAULTS: Preferences = { snap: false, button: true, buttonAt: { x: 0.5, y: 0 }, listAt: null };

const fraction = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;

function point(value: unknown): { x: number; y: number } | null {
  if (typeof value !== "object" || value === null) return null;
  const { x, y } = value as { x?: unknown; y?: unknown };
  return fraction(x) && fraction(y) ? { x, y } : null;
}

export function readPreferences(): Preferences {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (typeof saved !== "object" || saved === null) return DEFAULTS;
    const values = saved as Record<string, unknown>;
    return {
      snap: typeof values.snap === "boolean" ? values.snap : DEFAULTS.snap,
      button: typeof values.button === "boolean" ? values.button : DEFAULTS.button,
      buttonAt: point(values.buttonAt) ?? DEFAULTS.buttonAt,
      listAt: point(values.listAt),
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
