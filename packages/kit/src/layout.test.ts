import { describe, expect, it } from "vitest";
import { changePanel, dragTo, nudge, placePanel, placeSettings, readLayout, resizeSide, resizeTo, panelWidth, settingsSide, toggleGrowUp } from "./layout.ts";

const defaults = { "demo/a": { x: 0.5, y: 0.02 }, "demo/b": { x: 0, y: 1 } };

describe("readLayout", () => {
  it("aceita o salvo dentro dos limites; o resto volta ao padrão", () => {
    const initial = readLayout(null, defaults);
    expect(initial["demo/a"]).toEqual({ x: 0.5, y: 0.02, scale: 100, opacity: 80, visible: true, locked: false });
    for (const raw of ["{estragado", "null", "[]", '{"demo/a":null}', '"texto"']) expect(readLayout(raw, defaults)).toEqual(initial);
    const saved = readLayout(JSON.stringify({ "demo/a": { x: 3, y: -1, scale: 10, opacity: "50", locked: true, visible: "não" } }), defaults);
    expect(saved).toEqual({ ...initial, "demo/a": { x: 1, y: 0, scale: 60, opacity: 80, visible: true, locked: true } });
  });

  it("só traz os painéis instalados: o de um addon removido some", () => {
    expect(Object.keys(readLayout(JSON.stringify({ "velho/x": { x: 0.3 } }), defaults))).toEqual(["demo/a", "demo/b"]);
  });

  it("não deixa NaN nem Infinity passarem", () => {
    expect(readLayout('{"demo/a":{"x":1e999}}', defaults)["demo/a"]!.x).toBe(0.5);
  });
});

describe("changePanel", () => {
  it("junta a mudança e prende nos limites, com tamanho e opacidade inteiros", () => {
    const start = readLayout(null, defaults)["demo/a"]!;
    expect(changePanel(start, { scale: 250, opacity: 4.6, x: -2 })).toEqual({ ...start, scale: 200, opacity: 10, x: 0 });
    expect(changePanel(start, { scale: 123.4 }).scale).toBe(123);
  });
});

describe("placePanel", () => {
  it("põe em % e volta o mesmo tanto, crescendo a partir do mesmo ponto", () => {
    expect(placePanel({ x: 1, y: 0.25 }, 1.5)).toEqual({ left: "100%", top: "25%", transform: "translate(-100%, -25%) scale(1.5)", transformOrigin: "100% 25%" });
  });
});

describe("dragTo", () => {
  const area = { width: 1100, height: 700 };
  const panel = { width: 100, height: 100 };

  it("o deslocamento vira fração do espaço livre", () => {
    expect(dragTo({ x: 0.5, y: 0.5 }, { dx: 100, dy: -60 }, area, panel)).toEqual({ x: 0.6, y: 0.4 });
  });

  it("não sai da tela", () => {
    expect(dragTo({ x: 0.9, y: 0.1 }, { dx: 5000, dy: -5000 }, area, panel)).toEqual({ x: 1, y: 0 });
  });

  it("painel do tamanho da tela não divide por zero", () => {
    expect(dragTo({ x: 0.5, y: 0.5 }, { dx: 10, dy: 10 }, area, area)).toEqual({ x: 1, y: 1 });
  });
});

describe("resizeTo", () => {
  it("cresce só a parte do lado da alça", () => {
    // Preso na esquerda (x = 0): a alça à direita leva todo o crescimento.
    expect(resizeTo({ x: 0, scale: 100 }, 100, 200, "right")).toBe(150);
    // Preso no meio: metade do crescimento fica de cada lado, então o mouse anda metade.
    expect(resizeTo({ x: 0.5, scale: 100 }, 50, 200, "right")).toBe(150);
    // Alça à esquerda: puxar para a esquerda aumenta.
    expect(resizeTo({ x: 1, scale: 100 }, -100, 200, "left")).toBe(150);
  });

  it("fica entre 60% e 200%", () => {
    expect(resizeTo({ x: 0, scale: 100 }, -1000, 200, "right")).toBe(60);
    expect(resizeTo({ x: 0, scale: 100 }, 5000, 200, "right")).toBe(200);
  });

  it("a alça fica do lado mais longe da borda", () => {
    expect(resizeSide(0.2)).toBe("right");
    expect(resizeSide(0.8)).toBe("left");
  });
});

describe("nudge", () => {
  const panel = readLayout(null, defaults)["demo/b"]!;

  it("cada seta anda 2% e para na borda", () => {
    expect(nudge(panel, "ArrowRight")).toEqual({ x: 0.02, y: 1 });
    expect(nudge(panel, "ArrowDown")).toEqual({ x: 0, y: 1 });
    expect(nudge(panel, "ArrowLeft")).toEqual({ x: 0, y: 1 });
  });

  it("ignora outra tecla e painel travado", () => {
    expect(nudge(panel, "a")).toBeNull();
    expect(nudge({ ...panel, locked: true }, "ArrowUp")).toBeNull();
  });
});

describe("largura e altura escolhidas", () => {
  it("ficam dentro dos limites, voltam ao padrão sem valor e o layout estragado não as traz", () => {
    const base = { x: 0, y: 0, scale: 100, opacity: 80, visible: true, locked: false };
    expect(changePanel(base, { width: 5000, height: 10 })).toMatchObject({ width: 1600, height: 60 });
    expect(changePanel({ ...base, width: 400, height: 300 }, { width: undefined, height: undefined })).toMatchObject({ width: undefined, height: undefined });
    const read = readLayout(JSON.stringify({ "a/b": { width: 420.4, height: "alto" } }), { "a/b": { x: 0, y: 0 } });
    expect(read["a/b"]).toMatchObject({ width: 420 });
    expect(read["a/b"]?.height).toBeUndefined();
  });
});

describe("placeSettings", () => {
  const area = { width: 1920, height: 1080 };
  const card = { width: 720, height: 300 };
  it("abre colado ao painel: à direita, ou à esquerda quando não cabe", () => {
    // O ThreatScan no canto de cima à esquerda: as opções do lado dele, não do outro lado da tela.
    expect(placeSettings({ left: 40, top: 60, right: 260, bottom: 160 }, card, area)).toEqual({ left: 272, top: 60 });
    expect(placeSettings({ left: 1600, top: 500, right: 1880, bottom: 600 }, card, area)).toEqual({ left: 868, top: 500 });
  });
  it("painel largo ganha o cartão embaixo, ou em cima, sempre dentro da tela", () => {
    expect(placeSettings({ left: 410, top: 100, right: 1510, bottom: 400 }, card, area)).toEqual({ left: 410, top: 412 });
    expect(placeSettings({ left: 410, top: 600, right: 1510, bottom: 1000 }, card, area)).toEqual({ left: 410, top: 288 });
    expect(placeSettings({ left: 40, top: 1000, right: 260, bottom: 1060 }, card, area).top).toBe(768);
  });
});

describe("settingsSide", () => {
  it("abre o cartão longe do painel", () => {
    expect(settingsSide({ x: 0.1, y: 0.5 })).toBe("right");
    expect(settingsSide({ x: 0.9, y: 0.5 })).toBe("left");
    expect(settingsSide({ x: 0.5, y: 0.9 })).toBe("top");
    expect(settingsSide({ x: 0.5, y: 0.1 })).toBe("bottom");
  });
});

describe("crescer para cima", () => {
  const area = { width: 1000, height: 1000 };
  const size = { width: 200, height: 200 };

  it("a base fica em y e o painel sobe dali", () => {
    expect(placePanel({ x: 0, y: 0.9, growUp: true })).toMatchObject({ top: "90%", transform: "translate(0%, -100%) scale(1)", transformOrigin: "0% 100%" });
  });

  it("ligar e desligar não tira o painel do lugar", () => {
    // Topo em 400 px (0,5 do espaço livre de 800): a base fica em 600 px, 0,6 da tela.
    const up = toggleGrowUp({ y: 0.5 }, true, area, size);
    expect(up.growUp).toBe(true);
    expect(up.y).toBeCloseTo(0.6);
    expect(toggleGrowUp(up, false, area, size).y).toBeCloseTo(0.5);
  });

  it("arrastando, a base anda em fração da tela e o topo não sai por cima", () => {
    expect(dragTo({ x: 0, y: 0.6, growUp: true }, { dx: 0, dy: 100 }, area, size).y).toBeCloseTo(0.7);
    expect(dragTo({ x: 0, y: 0.6, growUp: true }, { dx: 0, dy: -900 }, area, size).y).toBeCloseTo(0.2);
  });

  it("o layout guarda o crescer para cima e a opacidade do painel", () => {
    const layout = readLayout(JSON.stringify({ "a/p": { growUp: true, alpha: 5 } }), { "a/p": { x: 0, y: 0 } });
    expect(layout["a/p"]).toMatchObject({ growUp: true, alpha: 20 });
  });
});

describe("largura do conteúdo", () => {
  it("a escolhida pela borda vale sempre", () => {
    expect(panelWidth(220, 300, 900, 1920, 100)).toBe(300);
  });

  it("sem escolha, exatamente a do conteúdo, nunca menor que a barra de título", () => {
    expect(panelWidth(220, undefined, 360, 1920, 100)).toBe(360);
    expect(panelWidth(220, undefined, 150, 1920, 100)).toBe(150);
    expect(panelWidth(220, undefined, 50, 1920, 100, 118)).toBe(118);
    // Sem a medida (painel sem autoWidth ou antes dela), a do manifesto.
    expect(panelWidth(220, undefined, undefined, 1920, 100, 118)).toBe(220);
  });

  it("o teto é 60% da tela, no tamanho escolhido", () => {
    expect(panelWidth(220, undefined, 5000, 1000, 100)).toBe(600);
    expect(panelWidth(220, undefined, 5000, 1000, 200)).toBe(300);
  });
});
