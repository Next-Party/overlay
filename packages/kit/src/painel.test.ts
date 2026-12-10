// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectPanel, showRows } from "./painel.ts";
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

  it("quem ouve o fechar pede o X do card; o clique do motor chama o ouvinte; sem ouvinte, sem X", () => {
    const { self, host, panel } = setup();
    const closed = vi.fn();
    // Antes do init o pedido espera: sai junto com o init.
    const stop = panel.onClose(closed);
    self.deliver(host, "https://motor.example", init);
    expect(host.posted.some(({ data }) => (data as { type: string; closable?: boolean }).type === "closable" && (data as { closable: boolean }).closable)).toBe(true);
    self.deliver(host, "https://motor.example", { overlay: 1, type: "close" });
    expect(closed).toHaveBeenCalledTimes(1);
    stop();
    expect(host.posted.at(-1)).toEqual({ data: { overlay: 1, type: "closable", closable: false }, target: "https://motor.example" });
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

  it("clicar num campo de texto do painel pede o teclado; sair do campo o devolve", async () => {
    const { self, host, panel } = setup();
    self.deliver(host, "https://motor.example", init);
    const field = document.createElement("input");
    const box = document.createElement("input");
    box.type = "checkbox";
    document.body.append(field, box);
    const asked = () => host.posted.map(({ data }) => data as { type: string; name?: string; data?: unknown }).filter((data) => data.name === "overlay.interact");

    box.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(asked()).toHaveLength(0);

    field.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(asked().at(-1)?.data).toEqual({ on: true });
    const { id } = host.posted.at(-1)!.data as { id: string };
    self.deliver(host, "https://motor.example", { overlay: 1, type: "reply", id, ok: true });
    await vi.waitFor(() => expect(document.activeElement).toBe(field));

    field.blur();
    vi.advanceTimersByTime(1);
    expect(asked().at(-1)?.data).toEqual({ on: false });
    field.remove();
    box.remove();
    panel.close();
  });

  it("com o teclado pedido pela própria página, o clique no campo não pede nem devolve", () => {
    const { self, host, panel } = setup();
    self.deliver(host, "https://motor.example", init);
    const field = document.createElement("input");
    document.body.append(field);
    const asked = () => host.posted.filter(({ data }) => (data as { name?: string }).name === "overlay.interact").length;
    void panel.request("overlay.interact", { on: true }).catch(() => undefined);
    expect(asked()).toBe(1);
    field.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    field.focus();
    field.blur();
    vi.advanceTimersByTime(1);
    expect(asked()).toBe(1);
    field.remove();
    panel.close();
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

  it("sem mãe nem quem abriu, fala pela ponte do app", async () => {
    vi.useRealTimers();
    const self = fakeWindow(document);
    self.parent = self;
    const heard = new Set<(message: unknown) => void>();
    const sent: unknown[] = [];
    (self as unknown as { overlayBridge: unknown }).overlayBridge = {
      send: (message: unknown) => sent.push(message),
      listen: (listener: (message: unknown) => void) => {
        heard.add(listener);
        return () => heard.delete(listener);
      },
    };
    const panel = connectPanel({ window: asWindow(self), autoHeight: false, allowedOrigins: ["https://nao.importa"] });
    expect(panel.standalone).toBe(false);
    expect(sent[0]).toEqual({ overlay: 1, type: "ready" });
    for (const listener of heard) listener({ ...init, role: "interface", panel: "interface" });
    expect(panel.info?.role).toBe("interface");

    const value = vi.fn();
    const data = vi.fn();
    panel.onData(data);
    panel.onShared("demo.sistemas", value);
    const listen = sent.at(-1) as { id: string; name: string; data: unknown };
    expect(listen).toMatchObject({ type: "request", name: "shared.listen", data: { key: "demo.sistemas" } });
    for (const listener of heard) listener({ overlay: 1, type: "reply", id: listen.id, ok: true, data: { value: ["Jita"] } });
    await Promise.resolve();
    await Promise.resolve();
    expect(value).toHaveBeenCalledWith(["Jita"]);
    // A partilha não chega aos ouvintes comuns.
    for (const listener of heard) listener({ overlay: 1, type: "data", data: ["Amarr"], from: "shared:demo.sistemas" });
    expect(value).toHaveBeenLastCalledWith(["Amarr"]);
    expect(data).not.toHaveBeenCalled();

    panel.share("demo.rota", 1);
    expect(sent.at(-1)).toMatchObject({ type: "request", name: "shared.publish", data: { key: "demo.rota", value: 1 } });
    panel.close();
  });
});

describe("showRows", () => {
  function list(count: number): HTMLElement {
    const box = document.createElement("div");
    box.innerHTML = `<ul>${"<li></li>".repeat(count)}</ul>`;
    box.getBoundingClientRect = () => ({ top: 100, bottom: 0 }) as DOMRect;
    box.querySelectorAll("li").forEach((item, index) => {
      item.getBoundingClientRect = () => ({ top: 120 + index * 20, bottom: 140 + index * 20 }) as DOMRect;
    });
    return box;
  }

  it("mostra as primeiras linhas e rola o resto", () => {
    const box = list(10);
    showRows(box, 5);
    // Cabeçalho de 20 px + 5 linhas de 20 px.
    expect(box.style.maxHeight).toBe("120px");
    expect(box.hasAttribute("data-overlay-rolagem")).toBe(true);
    expect(document.head.querySelectorAll("style").length).toBe(1);
    showRows(box, 4);
    expect(document.head.querySelectorAll("style").length).toBe(1);
  });

  it("com menos linhas que o limite, a caixa volta ao normal", () => {
    const box = list(3);
    box.style.maxHeight = "50px";
    box.setAttribute("data-overlay-rolagem", "");
    showRows(box, 5);
    expect(box.style.maxHeight).toBe("");
    expect(box.hasAttribute("data-overlay-rolagem")).toBe(false);
  });
});
