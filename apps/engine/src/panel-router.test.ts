import { describe, expect, it, vi } from "vitest";
import { PanelRouter } from "./panel-router.ts";

const fakeFrame = () => ({ postMessage: vi.fn() }) as unknown as Window & { postMessage: ReturnType<typeof vi.fn> };

describe("PanelRouter", () => {
  const router = new PanelRouter("https://motor.example");
  const crossOrigin = fakeFrame();
  const sameOrigin = fakeFrame();
  router.register("demo/a", crossOrigin, "https://addons.example/a.html");
  router.register("demo/b", sameOrigin, "https://motor.example/demo/b.html");

  it("painel de outra origem: só a origem dele vale, nos dois sentidos", () => {
    expect(router.handle({ source: crossOrigin, origin: "https://addons.example", data: { overlay: 1, type: "ready" } })).toEqual({ key: "demo/a", message: { overlay: 1, type: "ready" } });
    expect(router.handle({ source: crossOrigin, origin: "https://intruso.example", data: { overlay: 1, type: "ready" } })).toBeNull();
    router.post("demo/a", { type: "data", data: 1 });
    expect(crossOrigin.postMessage).toHaveBeenLastCalledWith({ overlay: 1, type: "data", data: 1 }, "https://addons.example");
  });

  it("painel da mesma origem roda opaco: as mensagens dele vêm de 'null'", () => {
    expect(router.handle({ source: sameOrigin, origin: "null", data: { overlay: 1, type: "ready" } })?.key).toBe("demo/b");
    // Se viesse com a origem do motor, o sandbox teria falhado: recusa.
    expect(router.handle({ source: sameOrigin, origin: "https://motor.example", data: { overlay: 1, type: "ready" } })).toBeNull();
    router.post("demo/b", { type: "data", data: 1 });
    expect(sameOrigin.postMessage).toHaveBeenLastCalledWith({ overlay: 1, type: "data", data: 1 }, "*");
  });

  it("janela desconhecida e mensagem fora do protocolo são ignoradas", () => {
    expect(router.handle({ source: fakeFrame(), origin: "https://addons.example", data: { overlay: 1, type: "ready" } })).toBeNull();
    expect(router.handle({ source: crossOrigin, origin: "https://addons.example", data: { overlay: 1, type: "configure" } })).toBeNull();
  });

  it("ao sair, o painel deixa de receber", () => {
    router.unregister("demo/a", crossOrigin);
    crossOrigin.postMessage.mockClear();
    router.post("demo/a", { type: "data", data: 2 });
    expect(crossOrigin.postMessage).not.toHaveBeenCalled();
  });
});
