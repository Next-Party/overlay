import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isAddonUrl, validateManifest } from "./manifesto.ts";
import { PERMISSION_NAMES } from "./permissoes.ts";

const good = {
  id: "mercado",
  name: "Mercado",
  game: "eve-online",
  description: "Preços dos itens.",
  version: "1.0.0",
  interface: "index.html",
  panels: [{ id: "precos", name: "Preços", url: "painel.html", width: 300, position: { x: 0.5, y: 0.1 } }],
  background: "fundo.html",
  permissions: ["overlay", "shortcuts"],
  theme: "eve",
  shares: ["eve.precos"],
  listens: ["eve.sistema"],
};

const errorsOf = (value: unknown) => {
  const result = validateManifest(value);
  return result.ok ? [] : result.errors;
};

describe("validateManifest", () => {
  it("aceita o manifesto completo e o mínimo", () => {
    expect(validateManifest(good)).toEqual({ ok: true, value: good });
    const minimum: Record<string, unknown> = { ...good, panels: [], permissions: [] };
    delete minimum.background;
    delete minimum.theme;
    expect(validateManifest(minimum).ok).toBe(true);
  });

  it("recusa campo desconhecido, permissão inventada e repetida", () => {
    expect(errorsOf({ ...good, extra: 1 })).toContain("extra: campo desconhecido");
    expect(errorsOf({ ...good, permissions: ["overlay", "game.memory"] })).toContain('permissions[1]: "game.memory" não existe');
    expect(errorsOf({ ...good, permissions: ["overlay", "overlay"] })).toContain("permissions: repetida");
  });

  it("quem tem painel precisa pedir overlay", () => {
    expect(errorsOf({ ...good, permissions: ["shortcuts"] })).toContain('permissions: quem tem painéis precisa pedir "overlay"');
  });

  it("confere cada painel: id, ids repetidos, reservados, largura e posição em fração", () => {
    const panel = good.panels[0]!;
    expect(errorsOf({ ...good, panels: [panel, panel] })).toContain("panels: id repetido");
    expect(errorsOf({ ...good, panels: [{ ...panel, id: "background" }] })[0]).toMatch(/reservado/);
    expect(errorsOf({ ...good, panels: [{ ...panel, id: "Preços" }] })).toContain("panels[0].id: kebab-case, até 64 letras");
    expect(errorsOf({ ...good, panels: [{ ...panel, width: 10 }] })).toContain("panels[0].width: inteiro de 40 a 2000");
    expect(errorsOf({ ...good, panels: [{ ...panel, position: { x: 1.5, y: 0 } }] })).toContain("panels[0].position: { x, y } entre 0 e 1");
    expect(errorsOf({ ...good, panels: [{ ...panel, height: 100 }] })).toContain("panels[0].height: campo desconhecido");
  });

  it("confere id, jogo, versão e textos", () => {
    expect(errorsOf({ ...good, id: "Mercado" })).toContain("id: kebab-case, até 64 letras");
    expect(errorsOf({ ...good, game: "EVE Online" })).toContain("game: kebab-case, até 64 letras");
    expect(errorsOf({ ...good, version: "1.0" })).toContain("version: no formato 1.2.3");
    expect(errorsOf({ ...good, name: " " })).toContain("name: texto de 1 a 60 letras");
    expect(errorsOf(null)).toEqual(["o manifesto precisa ser um objeto"]);
  });

  it("aceita o preview (access) e o ícone; recusa frase vazia, frases demais e ícone fora da origem", () => {
    expect(validateManifest({ ...good, access: ["Consulta o câmbio no site oficial."], icon: "icone.svg" }).ok).toBe(true);
    expect(errorsOf({ ...good, access: [""] })).toContain("access[0]: texto de 1 a 160 letras");
    expect(errorsOf({ ...good, access: Array.from({ length: 9 }, () => "x") })).toContain("access: no máximo 8");
    expect(errorsOf({ ...good, icon: "javascript:alert(1)" })).toContain("icon: https, http local ou caminho relativo");
  });

  it("pastas: leitura pede game.files, escrita pede game.addonFiles; caminho começa por uma raiz conhecida", () => {
    const folders = [
      { id: "saved", path: "{game}/WTF/Account/*/SavedVariables", match: "^NextParty\\.lua$", access: "read" },
      { id: "addon", path: "{game}/Interface/AddOns/NextParty", match: "^NextParty\\.(toc|lua)$", access: "write" },
    ];
    expect(validateManifest({ ...good, permissions: [...good.permissions, "game.files", "game.addonFiles"], folders }).ok).toBe(true);
    const errors = errorsOf({ ...good, folders });
    expect(errors).toContain('folders[0].access: pasta de leitura pede a permissão "game.files"');
    expect(errors).toContain('folders[1].access: pasta de escrita pede a permissão "game.addonFiles"');
    expect(errorsOf({ ...good, permissions: [...good.permissions, "game.files"], folders: [{ ...folders[0], path: "C:/Windows" }] })[0]).toMatch(/^folders\[0\]\.path/);
  });

  it("recusa endereço que rodaria fora da origem do addon", () => {
    for (const url of ["javascript:alert(1)", "data:text/html,oi", "//outro.example/x", "http://example.com/x", "https://user:senha@example.com/", "a\\b", "file:///c:/x"]) {
      expect(isAddonUrl(url), url).toBe(false);
      expect(errorsOf({ ...good, background: url })).toContain("background: https, http local ou caminho relativo");
    }
    for (const url of ["https://addons.example/x/", "http://localhost:5173/a.html", "http://127.0.0.1/a", "pasta/pagina.html", "./a.html", "/a.html"]) expect(isAddonUrl(url), url).toBe(true);
  });
});

describe("manifesto.schema.json", () => {
  const schema = JSON.parse(readFileSync(new URL("../manifesto.schema.json", import.meta.url), "utf8")) as {
    required: string[];
    properties: Record<string, { items?: { enum?: string[]; required?: string[]; properties?: Record<string, unknown> } }>;
  };

  it("diz o mesmo que o validador: campos, permissões e campos do painel", () => {
    // `shortcuts`, `access`, `icon` e `folders` são opcionais: o manifesto do exemplo não tem.
    expect(Object.keys(schema.properties).sort()).toEqual([...new Set([...Object.keys(good), "shortcuts", "access", "icon", "folders"])].sort());
    expect(schema.required.sort()).toEqual(["description", "game", "id", "interface", "name", "panels", "permissions", "version"]);
    expect(schema.properties.permissions!.items!.enum).toEqual(PERMISSION_NAMES);
    // `settings` é opcional: o painel do exemplo não tem.
    expect(Object.keys(schema.properties.panels!.items!.properties!).sort()).toEqual([...Object.keys(good.panels[0]!), "settings"].sort());
  });

  it("shares e listens: listas de chaves sem repetir", () => {
    expect(validateManifest({ ...good, shares: ["eve.intel-systems"], listens: ["eve.around"] }).ok).toBe(true);
    expect(errorsOf({ ...good, shares: "eve.x" })).toContain("shares: uma lista de chaves");
    expect(errorsOf({ ...good, listens: ["Eve.X"] })).toContain("listens[0]: minúsculas e números, separados por ponto ou hífen");
    expect(errorsOf({ ...good, shares: ["a", "a"] })).toContain("shares: repetida");
  });
});
