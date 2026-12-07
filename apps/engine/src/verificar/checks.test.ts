import { describe, expect, it } from "vitest";
import { checkManifest, checkPanel } from "./checks.ts";

const base = { id: "meu", name: "Meu", game: "jogo", description: "Faz algo.", version: "1.0.0", interface: "interface.html", permissions: ["overlay"] };
const panel = { id: "resumo", name: "Resumo", url: "resumo.html", width: 280, position: { x: 0, y: 0 } };
const URL_ = "https://addon.example/meu/manifest.json";

const statusOf = (checks: { label: string; status: string }[], label: string) => checks.find((check) => check.label.startsWith(label))?.status;

describe("checkManifest", () => {
  it("texto que não é JSON e manifesto inválido: nada aparece", () => {
    expect(checkManifest("{", URL_).checks[0]).toMatchObject({ status: "falta" });
    const invalid = checkManifest(JSON.stringify({ ...base, panels: [panel], permissions: [] }), URL_);
    expect(invalid.manifest).toBeNull();
    expect(invalid.checks[0]!.detail).toContain('precisa pedir "overlay"');
  });

  it("sem painéis, só aparece na página do addon", () => {
    const report = checkManifest(JSON.stringify({ ...base, panels: [] }), URL_);
    expect(statusOf(report.checks, "Painéis")).toBe("falta");
  });

  it("com painel, resolve o endereço a partir do manifesto", () => {
    const report = checkManifest(JSON.stringify({ ...base, panels: [panel] }), URL_);
    expect(report.panels.map((item) => item.url)).toEqual(["https://addon.example/meu/resumo.html"]);
    expect(statusOf(report.checks, "Endereço")).toBe("ok");
    expect(statusOf(report.checks, "Página de fundo")).toBe("info");
  });
});

describe("checkPanel", () => {
  const [installed] = checkManifest(JSON.stringify({ ...base, panels: [panel] }), URL_).panels;

  it("sem resposta, o card fica vazio", () => {
    const checks = checkPanel(installed!, { connected: false, previewHeight: null, liveHeight: null, requests: [] });
    expect(checks).toHaveLength(1);
    expect(checks[0]).toMatchObject({ status: "falta" });
  });

  it("marca a prévia, o vazio sem dados e os pedidos que o host recusaria", () => {
    const checks = checkPanel(installed!, {
      connected: true,
      previewHeight: 0,
      liveHeight: 0,
      requests: [
        { name: "clipboard.listen", data: {} },
        { name: "locale", data: undefined },
      ],
    });
    expect(statusOf(checks, "Exemplo na prévia")).toBe("aviso");
    expect(statusOf(checks, "Sem dados")).toBe("ok");
    const requests = checks.find((check) => check.label === "Pedidos ao host")!;
    expect(requests.status).toBe("falta");
    expect(requests.detail).toContain("clipboard.listen (pede clipboard.onShortcut)");
    expect(requests.detail).not.toContain("locale");
  });
});
