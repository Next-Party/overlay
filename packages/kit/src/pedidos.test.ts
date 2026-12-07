import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HOST_REQUESTS, missingPermissions, requestPermissions } from "./pedidos.ts";

describe("requestPermissions", () => {
  it("cada pedido com a sua permissão; o log do jogo junto pede a dele", () => {
    expect(requestPermissions("api", {})).toEqual([]);
    expect(requestPermissions("clipboard.listen", {})).toEqual(["clipboard.onShortcut"]);
    expect(requestPermissions("game.chatLogs.read", { game: true })).toEqual(["game.chatLogs", "game.gameLogs"]);
    expect(requestPermissions("process.list", {})).toBeNull();
  });

  it("missingPermissions diz o que falta no manifesto", () => {
    expect(missingPermissions("game.windows.open", {}, ["shortcuts"])).toEqual(["game.windows"]);
    expect(missingPermissions("game.windows.open", {}, ["game.windows"])).toEqual([]);
    expect(missingPermissions("nada", {}, [])).toBeNull();
  });

  it("a tabela do protocolo.md lista os mesmos pedidos", () => {
    const doc = readFileSync(new URL("../../../docs/protocolo.md", import.meta.url), "utf8");
    for (const name of Object.keys(HOST_REQUESTS)) expect(doc.includes(`\`${name}\``), name).toBe(true);
  });
});
