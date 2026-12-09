import { describe, expect, it } from "vitest";
import { validateGame } from "./jogo.ts";

const ok = {
  module: "poe2",
  game: "path-of-exile-2",
  name: "Path of Exile 2",
  windows: [{ exe: "^pathofexile.*\\.exe$", title: "^Path of Exile 2(\\s|$)" }],
  addons: ["poe2-cambio", "poe2-item"],
  code: "https://github.com/Next-Party/poe2-addons/tree/main/addons/{id}",
  notice: "Not affiliated with Grinding Gear Games.",
};

describe("validateGame", () => {
  it("aceita o jogo.json completo", () => {
    expect(validateGame(ok)).toEqual({ ok: true, value: ok });
  });

  it("aceita sem os opcionais e com a lista de addons vazia", () => {
    expect(validateGame({ module: "x", game: "x-game", name: "X", windows: [{ exe: "^x\\.exe$" }], addons: [] }).ok).toBe(true);
  });

  it("recusa addon de outro módulo, regex inválida e campo desconhecido", () => {
    const result = validateGame({ ...ok, addons: ["eve-gates"], windows: [{ exe: "(" }], extra: 1 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain('addons[0]: kebab-case começando por "poe2-"');
      expect(result.errors.some((error) => error.startsWith("windows[0].exe"))).toBe(true);
      expect(result.errors).toContain("extra: campo desconhecido");
    }
  });

  it("recusa sem regra de janela e código sem https", () => {
    const result = validateGame({ ...ok, windows: [], code: "http://x/{id}" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toEqual(["windows: ao menos uma regra", 'code: endereço https com "{id}"']);
  });
});
