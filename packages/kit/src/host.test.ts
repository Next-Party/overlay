import { describe, expect, it, vi } from "vitest";
import { connectPage, createHost, installedPanels, type LayoutStorage, localStorageLayout, type Transport, windowTransport } from "./host.ts";
import type { Manifest } from "./manifesto.ts";
import type { EngineToHost, HostToEngine } from "./protocolo.ts";
import { asWindow, fakeWindow } from "./testes-janela.ts";

const manifest: Manifest = {
  id: "demo",
  name: "Demo",
  game: "demo",
  description: "x",
  version: "1.0.0",
  interface: "index.html",
  background: "fundo.html",
  panels: [
    { id: "a", name: "A", url: "a.html", width: 200, position: { x: 0, y: 0 } },
    { id: "b", name: "B", url: "https://cdn.example/b.html", width: 200, position: { x: 1, y: 1 } },
  ],
  permissions: ["overlay"],
};

function fakeTransport() {
  const sent: HostToEngine[] = [];
  let listener: (message: EngineToHost) => void = () => undefined;
  const transport: Transport = {
    send: (message) => sent.push(message),
    listen: (next) => {
      listener = next;
      return () => undefined;
    },
  };
  return { transport, sent, receive: (message: EngineToHost) => listener(message) };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("installedPanels", () => {
  it("resolve os endereços a partir do manifesto", () => {
    const panels = installedPanels(manifest, "https://addons.example/demo/manifesto.json");
    expect(panels.map((panel) => [panel.key, panel.url])).toEqual([
      ["demo/a", "https://addons.example/demo/a.html"],
      ["demo/b", "https://cdn.example/b.html"],
    ]);
  });

  it("sem a permissão overlay, nenhum painel", () => {
    expect(installedPanels({ ...manifest, permissions: [] }, "https://addons.example/m.json")).toEqual([]);
  });
});

describe("createHost", () => {
  const panels = installedPanels(manifest, "https://addons.example/demo/manifesto.json");

  it("no ready, manda a configuração com o layout guardado e o modo", async () => {
    const { transport, sent, receive } = fakeTransport();
    const storage: LayoutStorage = { read: async () => '{"demo/a":{"x":0.3}}', write: vi.fn() };
    createHost({ transport, panels, theme: { "--a": "1px" }, storage, shortcuts: { edit: "F8" } });
    receive({ type: "ready" });
    await flush();
    expect(sent).toEqual([
      { type: "configure", panels, theme: { "--a": "1px" }, layout: '{"demo/a":{"x":0.3}}', shortcuts: { edit: "F8" } },
      { type: "mode", editing: false, hidden: false },
    ]);
    receive({ type: "layout", layout: "{}" });
    expect(storage.write).toHaveBeenCalledWith("{}");
  });

  it("leva dados só dentro do mesmo addon", () => {
    const { transport, sent, receive } = fakeTransport();
    const onData = vi.fn();
    const host = createHost({ transport, panels, theme: {}, storage: localStorageLayout(), onData });
    receive({ type: "data", panel: "demo/a", data: 1 });
    expect(onData).toHaveBeenCalledWith({ addon: "demo", from: "a", data: 1 });
    receive({ type: "data", panel: "demo/a", data: 2, to: "b" });
    expect(sent.at(-1)).toEqual({ type: "data", panel: "demo/b", data: 2, from: "a" });
    receive({ type: "data", panel: "outro/x", data: 3, to: "panels" });
    expect(sent).toHaveLength(1);
    host.sendData("demo/*", 4);
    expect(sent.slice(-2).map((message) => (message as { panel: string }).panel)).toEqual(["demo/a", "demo/b"]);
  });

  it("pedido sem quem atenda é recusado; com quem atenda, leva as permissões do host", async () => {
    const { transport, sent, receive } = fakeTransport();
    const onRequest = vi.fn(() => "12:00");
    createHost({ transport, panels, theme: {}, storage: localStorageLayout(), onRequest });
    // A mensagem diz ter mais permissões: vale o que o host instalou.
    receive({ type: "request", panel: "demo/a", addon: "demo", permissions: ["game.chatLogs"], id: "r1", name: "hora" });
    await flush();
    expect(onRequest).toHaveBeenCalledWith({ addon: "demo", from: "demo/a", permissions: ["overlay"], name: "hora", data: undefined });
    expect(sent.at(-1)).toEqual({ type: "reply", panel: "demo/a", id: "r1", ok: true, data: "12:00" });

    const other = fakeTransport();
    createHost({ transport: other.transport, panels, theme: {}, storage: localStorageLayout() });
    other.receive({ type: "request", panel: "demo/a", addon: "demo", permissions: [], id: "r2", name: "hora" });
    await flush();
    expect(other.sent.at(-1)).toMatchObject({ type: "reply", id: "r2", ok: false });
  });

  it("a página de fundo manda aos painéis e recebe deles pelo host", () => {
    const { transport, sent, receive } = fakeTransport();
    const host = createHost({ transport, panels, theme: {}, storage: localStorageLayout() });
    const self = fakeWindow();
    const page = fakeWindow();
    host.attachPage(connectPage({ target: asWindow(page), url: "https://addons.example/demo/fundo.html", addon: "demo", role: "background", permissions: ["overlay"], theme: {}, self: asWindow(self) }));

    self.deliver(page, "https://addons.example", { overlay: 1, type: "ready" });
    expect(page.posted[0]).toMatchObject({ data: { type: "init", role: "background", panel: "background" }, target: "https://addons.example" });

    self.deliver(page, "https://addons.example", { overlay: 1, type: "send", data: { count: 1 }, to: "a" });
    expect(sent.at(-1)).toEqual({ type: "data", panel: "demo/a", data: { count: 1 }, from: "background" });
    // De outra origem, ignorado.
    self.deliver(page, "https://intruso.example", { overlay: 1, type: "send", data: "x", to: "a" });
    expect(sent).toHaveLength(1);

    receive({ type: "data", panel: "demo/b", data: "oi", to: "background" });
    expect(page.posted.at(-1)).toEqual({ data: { overlay: 1, type: "data", data: "oi", from: "b" }, target: "https://addons.example" });
  });

  it("onLeave avisa quando a pessoa sai do editor pelo motor", () => {
    const { transport, receive } = fakeTransport();
    const onLeave = vi.fn();
    createHost({ transport, panels, theme: {}, storage: localStorageLayout(), onLeave });
    receive({ type: "leave" });
    expect(onLeave).toHaveBeenCalled();
  });
});

describe("partilhas entre addons", () => {
  const panels = installedPanels(manifest, "https://addons.example/demo/manifesto.json");
  const addons = [
    { id: "demo", game: "demo", shares: ["demo.sistemas"], listens: [] },
    { id: "rota", game: "demo", shares: [], listens: ["demo.sistemas"] },
    { id: "curioso", game: "demo", shares: [], listens: [] },
    { id: "outro-jogo", game: "outro", shares: [], listens: ["demo.sistemas"] },
  ];

  function page(host: ReturnType<typeof createHost>, addon: string) {
    const self = fakeWindow();
    const target = fakeWindow();
    const link = connectPage({ target: asWindow(target), url: `https://addons.example/${addon}/fundo.html`, addon, role: "background", permissions: [], theme: {}, self: asWindow(self) });
    host.attachPage(link);
    const say = (data: unknown) => self.deliver(target, "https://addons.example", data);
    say({ overlay: 1, type: "ready" });
    return { link, target, say, last: () => (target.posted.at(-1)?.data ?? null) as Record<string, unknown> | null };
  }

  it("leva só a chave declarada, só ao mesmo jogo, e guarda o último valor", async () => {
    const { transport } = fakeTransport();
    const onRequest = vi.fn();
    const host = createHost({ transport, panels, theme: {}, storage: localStorageLayout(), addons, onRequest });
    const rota = page(host, "rota");
    const outro = page(host, "outro-jogo");
    const curioso = page(host, "curioso");
    const demo = page(host, "demo");

    rota.say({ overlay: 1, type: "request", id: "1", name: "shared.listen", data: { key: "demo.sistemas" } });
    outro.say({ overlay: 1, type: "request", id: "1", name: "shared.listen", data: { key: "demo.sistemas" } });
    curioso.say({ overlay: 1, type: "request", id: "1", name: "shared.listen", data: { key: "demo.sistemas" } });
    await flush();
    expect(rota.last()).toMatchObject({ type: "reply", id: "1", ok: true, data: null });
    expect(curioso.last()).toMatchObject({ type: "reply", id: "1", ok: false });

    demo.say({ overlay: 1, type: "request", id: "2", name: "shared.publish", data: { key: "demo.sistemas", value: ["Jita"] } });
    await flush();
    expect(rota.target.posted.some(({ data }) => (data as { from?: string }).from === "shared:demo.sistemas")).toBe(true);
    expect(rota.target.posted.find(({ data }) => (data as { type: string }).type === "data")?.data).toEqual({ overlay: 1, type: "data", data: ["Jita"], from: "shared:demo.sistemas" });
    // Outro jogo e quem não declarou não recebem.
    expect(outro.target.posted.some(({ data }) => (data as { type: string }).type === "data")).toBe(false);
    expect(curioso.target.posted.some(({ data }) => (data as { type: string }).type === "data")).toBe(false);
    // O kit atende sozinho: nada vai ao onRequest.
    expect(onRequest).not.toHaveBeenCalled();

    // Publicar chave fora de shares é recusado.
    rota.say({ overlay: 1, type: "request", id: "3", name: "shared.publish", data: { key: "demo.sistemas", value: [] } });
    await flush();
    expect(rota.last()).toMatchObject({ type: "reply", id: "3", ok: false });

    // Quem assina depois recebe o último valor na resposta.
    const tarde = page(host, "rota");
    tarde.say({ overlay: 1, type: "request", id: "4", name: "shared.listen", data: { key: "demo.sistemas" } });
    await flush();
    expect(tarde.last()).toMatchObject({ type: "reply", id: "4", ok: true, data: { value: ["Jita"] } });

    // A página que saiu não recebe mais.
    host.detachPage(rota.link);
    const before = rota.target.posted.length;
    demo.say({ overlay: 1, type: "request", id: "5", name: "shared.publish", data: { key: "demo.sistemas", value: ["Amarr"] } });
    await flush();
    expect(rota.target.posted).toHaveLength(before);
  });

  it("painel assina pelo motor e recebe como data", async () => {
    const { transport, sent, receive } = fakeTransport();
    const host = createHost({ transport, panels, theme: {}, storage: localStorageLayout(), addons: [{ id: "demo", game: "demo", shares: ["demo.sistemas"], listens: ["demo.sistemas"] }] });
    receive({ type: "request", panel: "demo/a", addon: "demo", permissions: [], id: "r1", name: "shared.listen", data: { key: "demo.sistemas" } });
    await flush();
    const fundo = page(host, "demo");
    fundo.say({ overlay: 1, type: "request", id: "1", name: "shared.publish", data: { key: "demo.sistemas", value: 3 } });
    await flush();
    expect(sent).toContainEqual({ type: "data", panel: "demo/a", data: 3, from: "shared:demo.sistemas" });
  });
});

describe("windowTransport", () => {
  it("manda só para a origem do motor e só ouve a janela e a origem dele", () => {
    const self = fakeWindow();
    const engine = fakeWindow();
    const transport = windowTransport(asWindow(engine), "https://motor.example", asWindow(self));
    transport.send({ type: "mode", editing: true, hidden: false });
    expect(engine.posted).toEqual([{ data: { overlay: 1, type: "mode", editing: true, hidden: false }, target: "https://motor.example" }]);
    const heard = vi.fn();
    transport.listen(heard);
    self.deliver(engine, "https://outro.example", { overlay: 1, type: "leave" });
    self.deliver(fakeWindow(), "https://motor.example", { overlay: 1, type: "leave" });
    expect(heard).not.toHaveBeenCalled();
    self.deliver(engine, "https://motor.example", { overlay: 1, type: "leave" });
    expect(heard).toHaveBeenCalledWith({ overlay: 1, type: "leave" });
  });
});
