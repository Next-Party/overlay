/**
 * As escolhas do editor que valem para todos os painéis e ficam neste PC (no armazenamento do motor): encaixar na
 * grade ao arrastar e mostrar o botão do editor sobre o jogo. O layout de cada painel é do host; isto não.
 */
export interface Preferences {
  /** Arrastar encaixa na grade. */
  snap: boolean;
  /** O botão no topo da tela que abre o editor sem o atalho. */
  button: boolean;
}

const KEY = "overlay.preferencias";
const DEFAULTS: Preferences = { snap: false, button: true };

export function readPreferences(): Preferences {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (typeof saved !== "object" || saved === null) return DEFAULTS;
    const values = saved as Record<string, unknown>;
    return {
      snap: typeof values.snap === "boolean" ? values.snap : DEFAULTS.snap,
      button: typeof values.button === "boolean" ? values.button : DEFAULTS.button,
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
