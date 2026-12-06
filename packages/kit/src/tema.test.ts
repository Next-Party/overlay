import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanThemeVariables, isThemeValue, parseThemeCss, REQUIRED_THEME_VARIABLES, validateTheme } from "./tema.ts";

const root = new URL("../../../temas/", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const full = `:root {\n${REQUIRED_THEME_VARIABLES.map((name) => `  ${name}: 1px;`).join("\n")}\n}`;
const info = { id: "novo", name: "Novo", description: "Um tema." };

describe("parseThemeCss", () => {
  it("lê as variáveis e ignora comentários", () => {
    expect(parseThemeCss("/* oi */ :root { --a: #fff; --b-c: 0 2px rgb(0 0 0 / 0.4) }")).toEqual({ ok: true, value: { "--a": "#fff", "--b-c": "0 2px rgb(0 0 0 / 0.4)" } });
  });

  it("recusa outra regra, propriedade comum e valor perigoso", () => {
    expect(parseThemeCss(":root { --a: 1px } body { color: red }").ok).toBe(false);
    expect(parseThemeCss(".painel { --a: 1px }").ok).toBe(false);
    expect(parseThemeCss(":root { color: red }")).toEqual({ ok: false, errors: ['tema.css: "color" não é variável (--nome-em-kebab)'] });
    expect(parseThemeCss(":root { --a: url(https://rastreio.example/x.png) }").ok).toBe(false);
    expect(parseThemeCss(":root { --a: 1px; --a: 2px }")).toEqual({ ok: false, errors: ["tema.css: --a repetida"] });
  });

  it("isThemeValue barra o que buscaria algo fora ou abriria outra regra", () => {
    for (const value of ["url(x)", "image-set(x 1x)", "a\\62 c", "}", "", "javascript:x"]) expect(isThemeValue(value), value).toBe(false);
    expect(isThemeValue('"Chakra Petch", sans-serif')).toBe(true);
  });
});

describe("validateTheme", () => {
  it("exige o id igual à pasta e todas as variáveis do motor", () => {
    expect(validateTheme("novo", info, full).ok).toBe(true);
    expect(validateTheme("outro", info, full)).toEqual({ ok: false, errors: ['tema.json: id precisa ser "outro", o nome da pasta'] });
    const missing = validateTheme("novo", info, ":root { --overlay-font: x }");
    expect(missing.ok ? [] : missing.errors).toContain("tema.css: falta --overlay-accent");
    expect(validateTheme("novo", { ...info, autor: "x" }, full).ok).toBe(false);
  });

  it("os temas do repositório passam", () => {
    for (const folder of ["eve", "padrao"]) {
      const result = validateTheme(folder, JSON.parse(read(`${folder}/tema.json`)), read(`${folder}/tema.css`));
      expect(result.ok ? [] : result.errors, folder).toEqual([]);
    }
  });
});

describe("cleanThemeVariables", () => {
  it("deixa passar só variável válida", () => {
    expect(cleanThemeVariables({ "--a": "1px", b: "2px", "--c": 3, "--d": "url(x)" })).toEqual({ "--a": "1px" });
    expect(cleanThemeVariables(null)).toEqual({});
  });
});
