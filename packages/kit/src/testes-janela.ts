import { vi } from "vitest";

/** Uma janela de mentira: guarda quem ouve "message" e o que foi mandado por postMessage. */
export function fakeWindow(document?: Document) {
  const listeners = new Set<(event: MessageEvent) => void>();
  const win = {
    document,
    parent: undefined as unknown,
    opener: null,
    posted: [] as { data: unknown; target: string }[],
    postMessage: vi.fn((data: unknown, target: string) => {
      win.posted.push({ data, target });
    }),
    addEventListener: (_type: string, listener: (event: MessageEvent) => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: (event: MessageEvent) => void) => listeners.delete(listener),
    /** Entrega uma mensagem como se viesse de `source`, com a origem dada. */
    deliver(source: unknown, origin: string, data: unknown) {
      for (const listener of [...listeners]) listener({ source, origin, data } as MessageEvent);
    },
  };
  return win;
}

export type FakeWindow = ReturnType<typeof fakeWindow>;
export const asWindow = (win: FakeWindow) => win as unknown as Window;
