import type { Permission } from "./permissoes.ts";

/**
 * Os pedidos que os hosts atendem hoje e a permissão que cada um exige (a tabela de docs/protocolo.md). Fica no kit
 * para o host e o app que o envolve conferirem com a mesma lista: um pedido fora dela é recusado, e o que exige
 * permissão só passa se o manifesto instalado a declarar.
 */
export const HOST_REQUESTS: Readonly<Record<string, Permission | null>> = {
  app: null,
  user: null,
  "user.channel": null,
  locale: null,
  api: null,
  "realtime.subscribe": null,
  "realtime.addonSend": null,
  "voice.subscribe": null,
  "notify.sound": null,
  "account.connectEveStandings": null,
  "shortcuts.get": "shortcuts",
  "shortcuts.set": "shortcuts",
  "shortcuts.recording": "shortcuts",
  "shortcuts.listen": "shortcuts",
  "shortcuts.stop": "shortcuts",
  "clipboard.listen": "clipboard.onShortcut",
  "clipboard.stop": "clipboard.onShortcut",
  "game.chatLogs.read": "game.chatLogs",
  "game.chatLogs.folder": "game.chatLogs",
  "game.windows.open": "game.windows",
  "game.windows.close": "game.windows",
  "game.windows.list": "game.windows",
  // As pastas que o manifesto declara (`folders`): ler pede game.files; gravar e apagar, game.addonFiles. O app confere
  // também a pasta pedida com o `access` dela.
  "game.files.roots": "game.files",
  "game.files.list": "game.files",
  "game.files.read": "game.files",
  "game.files.write": "game.addonFiles",
  "game.files.remove": "game.addonFiles",
  "overlay.interact": "overlay",
  // As partilhas: o kit confere com shares e listens do manifesto, não com uma permissão.
  "shared.publish": null,
  "shared.listen": null,
};

/** As permissões que um pedido exige; nulo para nome desconhecido. Ler o log do jogo junto pede `game.gameLogs`. */
export function requestPermissions(name: string, data: unknown): Permission[] | null {
  if (!Object.hasOwn(HOST_REQUESTS, name)) return null;
  const permission = HOST_REQUESTS[name];
  const needs: Permission[] = permission ? [permission] : [];
  const game = typeof data === "object" && data !== null && (data as Record<string, unknown>).game === true;
  if (name === "game.chatLogs.read" && game) needs.push("game.gameLogs");
  return needs;
}

/** O que falta no manifesto para o pedido; nulo para nome desconhecido, lista vazia quando pode. */
export function missingPermissions(name: string, data: unknown, granted: readonly string[]): Permission[] | null {
  const needs = requestPermissions(name, data);
  return needs === null ? null : needs.filter((permission) => !granted.includes(permission));
}
