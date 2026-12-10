import { describe, expect, it } from "vitest";
import { validateManifest } from "./manifesto.ts";
import { type PanelSetting, panelOptions, readSavedOptions, settingDepth, settingShown, settingTabs, validateSettings } from "./opcoes.ts";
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
    expect(errorsOf([{ id: "x", label: "X", type: "cor", default: 1 }])).toEqual(['settings[0].type: "toggle", "choice", "range", "multi", "color"']);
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

  it("várias escolhas: só valores conhecidos, sem repetir, no máximo max, na ordem marcada", () => {
    const colunas: PanelSetting = { id: "colunas", label: "Colunas", type: "multi", default: ["perigo", "naves"], max: 3, ordered: true, options: ["perigo", "naves", "corp", "marcas"].map((value) => ({ value, label: value })) };
    expect(errorsOf([colunas])).toEqual([]);
    expect(errorsOf([{ ...colunas, default: ["sumiu"] }])).toEqual(["settings[0].default: só valores de options, no máximo max"]);
    expect(errorsOf([{ ...colunas, max: 9 }])).toEqual(["settings[0].max: inteiro de 1 até o número de escolhas"]);
    expect(panelOptions([colunas], { colunas: ["marcas", "sumiu", "corp", "marcas", "perigo", "naves"] })).toEqual({ colunas: ["marcas", "corp", "perigo"] });
    expect(panelOptions([colunas], { colunas: "perigo" })).toEqual({ colunas: ["perigo", "naves"] });
  });

  it("cor: #rrggbb, e a guardada estragada volta ao padrão", () => {
    const cor: PanelSetting = { id: "cor", label: "Cor", type: "color", default: "#ff0000" };
    expect(errorsOf([cor])).toEqual([]);
    expect(errorsOf([{ ...cor, default: "vermelho" }])).toEqual(["settings[0].default: cor #rrggbb"]);
    expect(panelOptions([cor], { cor: "#00FF00" })).toEqual({ cor: "#00ff00" });
    expect(panelOptions([cor], { cor: "azul" })).toEqual({ cor: "#ff0000" });
  });

  it("showIf aponta para uma opção de antes, e a dependente some com a outra desligada", () => {
    const placar: PanelSetting = { id: "placar", label: "Placar", type: "toggle", default: true };
    const linhas: PanelSetting = { id: "linhas", label: "Linhas", type: "range", default: 5, min: 3, max: 20, showIf: { id: "placar", value: true } };
    const fonte: PanelSetting = { id: "fonte", label: "Fonte", type: "choice", default: "a", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }], showIf: { id: "linhas", value: true } };
    expect(errorsOf([placar, linhas])).toEqual([]);
    expect(errorsOf([linhas, placar])).toEqual(["settings[0].showIf.id: uma opção declarada antes neste painel"]);
    expect(errorsOf([placar, { ...linhas, showIf: { id: "placar", value: "sim" } }])).toEqual(["settings[1].showIf.value: true/false para toggle, um valor de options para choice e multi"]);
    expect(errorsOf([placar, linhas, fonte])).toEqual(["settings[2].showIf.value: true/false para toggle, um valor de options para choice e multi"]);
    const all = [placar, linhas];
    expect(settingShown(linhas, all, { placar: true })).toBe(true);
    expect(settingShown(linhas, all, { placar: false })).toBe(false);
    expect(settingDepth(linhas, all)).toBe(1);
    expect(settingDepth(placar, all)).toBe(0);
  });

  it("abas: toda opção diz a sua, até 12 por aba e 6 abas", () => {
    const tabbed = Array.from({ length: 14 }, (_, index): PanelSetting => ({ id: `o${index}`, label: `O${index}`, type: "toggle", default: false, tab: index < 7 ? "Contagem" : "Colunas" }));
    expect(errorsOf(tabbed)).toEqual([]);
    expect(settingTabs(tabbed)).toEqual(["Contagem", "Colunas"]);
    expect(errorsOf([...tabbed, { id: "solta", label: "Solta", type: "toggle", default: false }])).toEqual(["settings: com abas, toda opção diz a sua (tab)"]);
    const flat = Array.from({ length: 13 }, (_, index): PanelSetting => ({ id: `o${index}`, label: `O${index}`, type: "toggle", default: false }));
    expect(errorsOf(flat)).toEqual(["settings: no máximo 12"]);
  });

  it("o layout guarda listas curtas de texto (as várias escolhas)", () => {
    expect(readSavedOptions({ colunas: ["a", "b"], ruim: ["a", 1] })).toEqual({ colunas: ["a", "b"] });
  });
});
