import { describe, expect, it } from "vitest";
import { buildRegistry, validateAddonSet } from "./registro.ts";
import { REQUIRED_THEME_VARIABLES } from "./tema.ts";

const css = `:root { ${REQUIRED_THEME_VARIABLES.map((name) => `${name}: 1px;`).join(" ")} }`;
const theme = (id: string) => ({ folder: id, json: { id, name: id, description: "Tema." }, css });
const set = {
  id: "meu-jogo",
  name: "Addons do Meu Jogo",
  game: "meu-jogo",
  description: "Addons.",
  repository: "https://github.com/exemplo/addons",
  commit: "a".repeat(40),
  index: "https://addons.example/indice.json",
};

describe("buildRegistry", () => {
  it("lista temas e conjuntos em ordem de id, com o commit", () => {
    const result = buildRegistry({ themes: [theme("z"), theme("a")], sets: [{ file: "meu-jogo.json", json: set }], commit: "b".repeat(40) });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.themes.map((item) => item.id)).toEqual(["a", "z"]);
    expect(result.value.themes[0]).toMatchObject({ css: "temas/a/tema.css", variables: { "--overlay-font": "1px" } });
    expect(result.value.sets).toEqual([set]);
    expect(result.value).toMatchObject({ version: 1, commit: "b".repeat(40) });
  });

  it("um erro derruba tudo: a CI não publica meia lista", () => {
    const result = buildRegistry({ themes: [theme("a"), { ...theme("b"), css: ":root { --x: 1 }" }], sets: [] });
    expect(result.ok).toBe(false);
    expect(result.ok ? [] : result.errors[0]).toMatch(/^temas\/b: /);
  });

  it("sem conjuntos ainda, sai a lista vazia", () => {
    const result = buildRegistry({ themes: [theme("a")], sets: [] });
    expect(result.ok && result.value.sets).toEqual([]);
    expect(result.ok && result.value.commit).toBeNull();
  });
});

describe("validateAddonSet", () => {
  it("exige id igual ao arquivo, https e o commit inteiro", () => {
    expect(validateAddonSet("meu-jogo.json", set).ok).toBe(true);
    const errors = (value: unknown) => {
      const result = validateAddonSet("meu-jogo.json", value);
      return result.ok ? [] : result.errors;
    };
    expect(errors({ ...set, id: "outro" })).toContain('meu-jogo.json: id precisa ser "meu-jogo", o nome do arquivo');
    expect(errors({ ...set, repository: "http://github.com/x" })).toContain("meu-jogo.json: repository precisa ser https");
    expect(errors({ ...set, commit: "abc123" })).toContain("meu-jogo.json: commit com os 40 caracteres do hash");
    expect(errors({ ...set, extra: true })).toContain("meu-jogo.json: extra: campo desconhecido");
  });
});
