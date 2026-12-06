import { type EngineToPanel, envelope, panelMessageOrigin, panelTargetOrigin, type PanelToEngine, parsePanelToEngine } from "@overlay/kit";

interface Entry {
  window: Window;
  /** A origem que as mensagens dele trazem ("null" quando o sandbox o deixa opaco). */
  origin: string;
  /** Para onde mandar: a origem dele, ou "*" só quando ela é opaca. */
  target: string;
}

/**
 * Liga cada iframe de painel à chave dele. Uma mensagem só vale se vier da janela registrada e com a origem esperada
 * para o endereço dela; o resto é ignorado em silêncio.
 */
export class PanelRouter {
  private readonly entries = new Map<string, Entry>();
  private readonly engineOrigin: string;

  constructor(engineOrigin: string) {
    this.engineOrigin = engineOrigin;
  }

  register(key: string, window: Window, url: string): void {
    this.entries.set(key, { window, origin: panelMessageOrigin(url, this.engineOrigin), target: panelTargetOrigin(url, this.engineOrigin) });
  }

  unregister(key: string, window: Window | null): void {
    if (this.entries.get(key)?.window === window || window === null) this.entries.delete(key);
  }

  post(key: string, message: EngineToPanel): void {
    const entry = this.entries.get(key);
    entry?.window.postMessage(envelope(message), entry.target);
  }

  handle(event: { source: unknown; origin: string; data: unknown }): { key: string; message: PanelToEngine } | null {
    for (const [key, entry] of this.entries) {
      if (entry.window !== event.source) continue;
      if (event.origin !== entry.origin) return null;
      const message = parsePanelToEngine(event.data);
      return message ? { key, message } : null;
    }
    return null;
  }
}
