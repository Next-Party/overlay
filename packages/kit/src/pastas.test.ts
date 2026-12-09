import { describe, expect, it } from "vitest";
import { validateGame } from "./jogo.ts";
import { parseFolderPath, validateFolders } from "./pastas.ts";

describe("parseFolderPath", () => {
  it("separa a raiz e as pastas; aceita / e barra invertida, * e ..", () => {
    expect(parseFolderPath("{game}/WTF/Account/*/SavedVariables")).toEqual({ root: "{game}", segments: ["WTF", "Account", "*", "SavedVariables"] });
    expect(parseFolderPath("%DOCUMENTS%\\EVE\\logs")).toEqual({ root: "%DOCUMENTS%", segments: ["EVE", "logs"] });
    expect(parseFolderPath("{game}/..")).toEqual({ root: "{game}", segments: [".."] });
  });

  it("recusa raiz desconhecida, letra de unidade e nomes estranhos", () => {
    expect(parseFolderPath("C:/Windows")).toBeNull();
    expect(parseFolderPath("{game}/a:b")).toBeNull();
    expect(parseFolderPath("{game}/x?")).toBeNull();
    expect(parseFolderPath(" {game}")).toBeNull();
  });
});

describe("validateFolders", () => {
  it("recusa id repetido, regex inválida e campo desconhecido", () => {
    const errors: string[] = [];
    validateFolders(
      [
        { id: "a", path: "{game}", match: "(", access: "read" },
        { id: "a", path: "{game}", match: ".", access: "read", extra: 1 },
      ],
      ["game.files"],
      errors,
    );
    expect(errors).toContain("folders[0].match: expressão regular válida, até 200 letras");
    expect(errors).toContain("folders[1].id: repetido");
    expect(errors).toContain("folders[1].extra: campo desconhecido");
  });
});

describe("folders do jogo.json", () => {
  const jogo = { module: "wow", game: "world-of-warcraft", name: "World of Warcraft", windows: [{ exe: "^wow\\.exe$" }], addons: [] };
  it("aceita as pastas comuns com uma raiz do Windows", () => {
    expect(validateGame({ ...jogo, folders: ["%PROGRAMFILES(X86)%/World of Warcraft/_retail_"] }).ok).toBe(true);
  });
  it("recusa * e .. e raiz desconhecida", () => {
    const result = validateGame({ ...jogo, folders: ["%PROGRAMFILES%/*/x", "{game}/a", "%APPDATA%/../x"] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toHaveLength(3);
  });
});
