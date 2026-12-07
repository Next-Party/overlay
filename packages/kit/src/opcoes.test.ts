import { describe, expect, it } from "vitest";
import { validateManifest } from "./manifesto.ts";
import { type PanelSetting, panelOptions, readSavedOptions, validateSettings } from "./opcoes.ts";
import { readLayout } from "./layout.ts";

const settings: PanelSetting[] = [
  { id: "linhas", label: "Linhas", type: "range", default: 5, min: 1, max: 10 },
  { id: "modo", label: "Mostrar", type: "choice", default: "ameacas", options: [{ value: "ameacas", label: "Só ameaças" }, { value: "todos", label: "Todos" }] },
  { id: "corp", label: "Corporação", type: "toggle", default: true },
];

function errorsOf(value: unknown): string[] {
  const errors: string[] = [];
  validateSettings(value, "settings", errors);
  return errors;
}

describe("opções do painel", () => {
  it("aceita as três formas e recusa o que não fecha", () => {
    expect(errorsOf(settings)).toEqual([]);
    expect(errorsOf([{ id: "x", label: "X", type: "cor", default: 1 }])).toEqual(['settings[0].type: "toggle", "choice" ou "range"']);
    expect(errorsOf([{ id: "x", label: "X", type: "range", default: 20, min: 1, max: 10 }])).toEqual(["settings[0].default: entre min e max"]);
    expect(errorsOf([{ id: "x", label: "X", type: "choice", default: "c", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }] }])).toEqual(["settings[0].default: um dos valores de options"]);
    expect(errorsOf([{ id: "x", label: "X", type: "toggle", default: true, extra: 1 }])).toEqual(["settings[0].extra: campo desconhecido"]);
    expect(errorsOf([settings[2], settings[2]])).toEqual(["settings[1].id: repetido"]);
  });

  it("o manifesto confere as opções de cada painel", () => {
    const manifest = { id: "a", name: "A", game: "g", description: "d", version: "1.0.0", interface: "i.html", permissions: ["overlay"], panels: [{ id: "p", name: "P", url: "p.html", width: 300, position: { x: 0, y: 0 }, settings: [{ id: "x", label: "X", type: "toggle", default: "sim" }] }] };
    const result = validateManifest(manifest);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toContain("panels[0].settings[0].default: true ou false");
  });

  it("o painel recebe o escolhido, ou o padrão quando o escolhido não serve mais", () => {
    expect(panelOptions(settings, { linhas: 40, modo: "sumiu", corp: false })).toEqual({ linhas: 10, modo: "ameacas", corp: false });
    expect(panelOptions(settings, undefined)).toEqual({ linhas: 5, modo: "ameacas", corp: true });
    expect(panelOptions(undefined, { linhas: 3 })).toEqual({});
  });

  it("o layout guarda só valores simples, e o recolhido", () => {
    expect(readSavedOptions({ a: true, b: 2, c: "x", d: { mal: 1 }, e: null })).toEqual({ a: true, b: 2, c: "x" });
    expect(readSavedOptions("nada")).toBeUndefined();
    const layout = readLayout(JSON.stringify({ "a/p": { collapsed: true, options: { linhas: 3 } } }), { "a/p": { x: 0, y: 0 } });
    expect(layout["a/p"]).toMatchObject({ collapsed: true, options: { linhas: 3 } });
  });
});
