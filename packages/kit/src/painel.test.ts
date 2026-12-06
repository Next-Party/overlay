// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectPanel } from "./painel.ts";
import { asWindow, fakeWindow } from "./testes-janela.ts";

const state = { editing: false, visible: true, scale: 100, opacity: 80, preview: false };
const init = { overlay: 1, type: "init", addon: "demo", panel: "notas", role: "panel", theme: { "--overlay-text": "#fff" }, state };

function setup(options: { allowedOrigins?: string[] } = {}) {
  const self = fakeWindow(document);
  const host = fakeWindow();
  const panel = connectPanel({ window: asWindow(self), host: asWindow(host), autoHeight: false, ...options });
  return { self, host, panel };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.documentElement.removeAttribute("style");
});

describe("connectPanel", () => {
  it("antes do init só manda o ready, sem nada dentro, e repete até ser ouvido", () => {
    const { host, panel } = setup();
    expect(host.posted).toEqual([{ data: { overlay: 1, type: "ready" }, target: "*" }]);
    panel.send({ segredo: 1 });
    expect(host.posted).toHaveLength(1);
    vi.advanceTimersByTime(600);
    expect(host.posted.length).toBeGreaterThan(1);
    expect(host.posted.every(({ data, target }) => target === "*" && (data as { type: string }).type === "ready")).toBe(true);
  });

  it("o init fixa a origem: depois disso, só ela é ouvida e só ela recebe", () => {
    const { self, host, panel } = setup();
    self.deliver(host, "https://motor.example", init);
    expect(panel.info).toEqual({ addon: "demo", panel: "notas", role: "panel" });
    expect(document.documentElement.style.getPropertyValue("--overlay-text")).toBe("#fff");

    const seen = vi.fn();
    panel.onData(seen);
    self.deliver(host, "https://outro.example", { overlay: 1, type: "data", data: "intruso" });
    expect(seen).not.toHaveBeenCalled();
    self.deliver(host, "https://motor.example", { overlay: 1, type: "data", data: "ok", from: "background" });
    expect(seen).toHaveBeenCalledWith("ok", "background");

    panel.send({ a: 1 }, "interface");
    expect(host.posted.at(-1)).toEqual({ data: { overlay: 1, type: "send", data: { a: 1 }, to: "interface" }, target: "https://motor.example" });
    // O ready para de repetir.
    const count = host.posted.length;
    vi.advanceTimersByTime(2000);
    expect(host.posted).toHaveLength(count);
  });

  it("ignora mensagem de outra janela, mesmo com a origem certa", () => {
    const { self, panel } = setup();
    const other = fakeWindow();
    self.deliver(other, "https://motor.example", init);
    expect(panel.info).toBeNull();
  });

  it("com allowedOrigins, só uma delas pode mandar o init", () => {
    const { self, host, panel } = setup({ allowedOrigins: ["https://motor.example"] });
    self.deliver(host, "https://intruso.example", init);
    expect(panel.info).toBeNull();
    self.deliver(host, "https://motor.example", init);
    expect(panel.info).not.toBeNull();
  });

  it("motor com origem opaca recebe com '*', que é o único destino possível", () => {
    const { self, host, panel } = setup();
    self.deliver(host, "null", init);
    panel.reportHeight(120, true);
    expect(host.posted.at(-1)).toEqual({ data: { overlay: 1, type: "height", height: 120, empty: true }, target: "*" });
  });

  it("pedido espera a resposta com o mesmo id; recusa vira erro", async () => {
    const { self, host, panel } = setup();
    self.deliver(host, "https://motor.example", init);
    const asked = panel.request("hora");
    const { id } = host.posted.at(-1)!.data as { id: string };
    self.deliver(host, "https://motor.example", { overlay: 1, type: "reply", id, ok: true, data: "12:00" });
    await expect(asked).resolves.toBe("12:00");
    const refused = panel.request("memoria");
    const second = (host.posted.at(-1)!.data as { id: string }).id;
    self.deliver(host, "https://motor.example", { overlay: 1, type: "reply", id: second, ok: false, error: "sem permissão" });
    await expect(refused).rejects.toThrow("sem permissão");
  });

  it("troca de tema tira as variáveis do tema anterior", () => {
    const { self, host } = setup();
    self.deliver(host, "https://motor.example", { ...init, theme: { "--a": "1px", "--b": "2px" } });
    self.deliver(host, "https://motor.example", { overlay: 1, type: "theme", theme: { "--b": "3px" } });
    expect(document.documentElement.style.getPropertyValue("--a")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--b")).toBe("3px");
  });

  it("sem janela-mãe, não manda nada", () => {
    const self = fakeWindow(document);
    const panel = connectPanel({ window: asWindow(self), host: asWindow(self), autoHeight: false });
    expect(panel.standalone).toBe(true);
    expect(self.posted).toEqual([]);
  });
});
