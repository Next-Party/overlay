import { describe, expect, it } from "vitest";
import {
  envelope,
  fromExpected,
  isPanelUrl,
  panelMessageOrigin,
  panelSandbox,
  panelTargetOrigin,
  parseEngineToHost,
  parseEngineToPanel,
  parseHostToEngine,
  parsePanelToEngine,
} from "./protocolo.ts";

const engine = "https://motor.example";
const state = { editing: false, visible: true, scale: 100, opacity: 80, preview: false };

describe("mensagens", () => {
  it("só vale a versão 1, com o tipo da direção certa", () => {
    expect(parsePanelToEngine({ overlay: 1, type: "ready" })).toEqual({ overlay: 1, type: "ready" });
    expect(parsePanelToEngine({ overlay: 2, type: "ready" })).toBeNull();
    expect(parsePanelToEngine({ type: "ready" })).toBeNull();
    // A largura do conteúdo é opcional na altura; número errado recusa a mensagem.
    expect(parsePanelToEngine({ overlay: 1, type: "height", height: 80, width: 320 })).not.toBeNull();
    expect(parsePanelToEngine({ overlay: 1, type: "height", height: 80, width: "larga" })).toBeNull();
    // "configure" é do host para o motor: o painel não pode mandar.
    expect(parsePanelToEngine({ overlay: 1, type: "configure", panels: [], theme: {}, layout: null })).toBeNull();
    expect(parseHostToEngine({ overlay: 1, type: "configure", panels: [], theme: {}, layout: null })).not.toBeNull();
    expect(parseEngineToHost({ overlay: 1, type: "leave" })).not.toBeNull();
    expect(parseEngineToHost({ overlay: 1, type: "pointer", over: true })).not.toBeNull();
    expect(parseEngineToHost({ overlay: 1, type: "pointer", over: "sim" })).toBeNull();
    expect(parseEngineToHost({ overlay: 1, type: "zoom", step: -1 })).not.toBeNull();
    expect(parseEngineToHost({ overlay: 1, type: "zoom", step: 5 })).toBeNull();
    expect(parseEngineToHost("texto")).toBeNull();
    expect(parseEngineToHost({ overlay: 1, type: "toString" })).toBeNull();
  });

  it("confere os campos de cada tipo", () => {
    expect(parsePanelToEngine({ overlay: 1, type: "height", height: "100" })).toBeNull();
    expect(parsePanelToEngine({ overlay: 1, type: "height", height: Number.NaN })).toBeNull();
    expect(parsePanelToEngine({ overlay: 1, type: "send", data: { a: 1 }, to: 5 })).toBeNull();
    expect(parsePanelToEngine({ overlay: 1, type: "send", data: { a: 1 }, to: "notas" })).not.toBeNull();
    expect(parseEngineToPanel({ overlay: 1, type: "init", addon: "a", panel: "b", role: "outro", theme: {}, state })).toBeNull();
    expect(parseEngineToPanel({ overlay: 1, type: "init", addon: "a", panel: "b", role: "background", theme: {}, state })).not.toBeNull();
    expect(parseHostToEngine({ overlay: 1, type: "mode", editing: "sim", hidden: false })).toBeNull();
    expect(parseHostToEngine({ overlay: 1, type: "configure", panels: [{ key: "x" }], theme: {}, layout: null })).toBeNull();
  });

  it("o tema passa pelo filtro: só variáveis com valor seguro", () => {
    const message = parseEngineToPanel({ overlay: 1, type: "theme", theme: { "--overlay-text": "#fff", color: "red", "--x": "url(https://rastreio.example)" } });
    expect(message).toEqual({ overlay: 1, type: "theme", theme: { "--overlay-text": "#fff" } });
  });

  it("envelope põe a versão", () => {
    expect(envelope({ type: "ready" })).toEqual({ overlay: 1, type: "ready" });
  });
});

describe("origens", () => {
  it("painel de outra origem: mantém a origem, recebe só nela", () => {
    const url = "https://addons.example/demo/painel.html";
    expect(panelSandbox(url, engine)).toBe("allow-scripts allow-same-origin");
    expect(panelTargetOrigin(url, engine)).toBe("https://addons.example");
    expect(panelMessageOrigin(url, engine)).toBe("https://addons.example");
  });

  it("painel da mesma origem do motor: opaco, sem allow-same-origin", () => {
    const url = "https://motor.example/demo/painel.html";
    expect(panelSandbox(url, engine)).toBe("allow-scripts");
    expect(panelTargetOrigin(url, engine)).toBe("*");
    expect(panelMessageOrigin(url, engine)).toBe("null");
    // Porta diferente já é outra origem.
    expect(panelSandbox("https://motor.example:8443/x", engine)).toBe("allow-scripts allow-same-origin");
  });

  it("só http(s) vira iframe", () => {
    expect(isPanelUrl("https://a.example/")).toBe(true);
    expect(isPanelUrl("javascript:alert(1)")).toBe(false);
    expect(isPanelUrl("data:text/html,x")).toBe(false);
    expect(isPanelUrl("relativo.html")).toBe(false);
  });

  it("fromExpected exige a mesma janela e a mesma origem", () => {
    const win = {};
    expect(fromExpected({ source: win, origin: "https://a.example" }, win, "https://a.example")).toBe(true);
    expect(fromExpected({ source: {}, origin: "https://a.example" }, win, "https://a.example")).toBe(false);
    expect(fromExpected({ source: win, origin: "https://b.example" }, win, "https://a.example")).toBe(false);
    expect(fromExpected({ source: null, origin: "https://a.example" }, null, "https://a.example")).toBe(false);
  });
});
