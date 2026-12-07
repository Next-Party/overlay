import { describe, expect, it } from "vitest";
import { isShortcutKey, shortcutLabel, validateShortcuts } from "./atalhos.ts";
import { validateManifest } from "./manifesto.ts";

function errorsOf(value: unknown): string[] {
  const errors: string[] = [];
  validateShortcuts(value, errors);
  return errors;
}

describe("atalhos do manifesto", () => {
  it("tecla comum só com Ctrl, Alt ou Meta; F1–F24 podem ir sozinhas", () => {
    expect(isShortcutKey("Ctrl+Alt+KeyR")).toBe(true);
    expect(isShortcutKey("F8")).toBe(true);
    expect(isShortcutKey("Shift+F9")).toBe(true);
    expect(isShortcutKey("KeyR")).toBe(false);
    expect(isShortcutKey("Shift+KeyR")).toBe(false);
    expect(isShortcutKey("Ctrl+Ctrl+KeyR")).toBe(false);
    expect(isShortcutKey("Ctrl+r")).toBe(false);
  });

  it("confere id, nome e tecla, e recusa o que não fecha", () => {
    expect(errorsOf([{ id: "abrir", label: "Abrir", default: "Ctrl+Alt+KeyR" }])).toEqual([]);
    expect(errorsOf([{ id: "abrir", label: { "pt-BR": "Abrir", en: "Open" }, default: "F8" }])).toEqual([]);
    expect(errorsOf([{ id: "abrir", label: { en: "Open" }, default: "F8" }])[0]).toContain("label");
    expect(errorsOf([{ id: "Abrir", label: "Abrir", default: "KeyR" }])).toHaveLength(2);
    expect(errorsOf([{ id: "a", label: "A", default: "F1" }, { id: "a", label: "B", default: "F2" }])).toEqual(["shortcuts[1].id: repetido"]);
  });

  it("o nome no idioma da pessoa, ou o em português", () => {
    expect(shortcutLabel({ "pt-BR": "Abrir", en: "Open" }, "en")).toBe("Open");
    expect(shortcutLabel({ "pt-BR": "Abrir", en: "Open" }, "es")).toBe("Abrir");
    expect(shortcutLabel("Abrir", "en")).toBe("Abrir");
  });

  it("quem declara atalho precisa pedir a permissão shortcuts", () => {
    const manifest = { id: "a", name: "A", game: "g", description: "d", version: "1.0.0", interface: "i.html", panels: [], permissions: [], shortcuts: [{ id: "abrir", label: "Abrir", default: "F8" }] };
    const result = validateManifest(manifest);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toContain('permissions: quem declara atalhos precisa pedir "shortcuts"');
    expect(validateManifest({ ...manifest, permissions: ["shortcuts"] }).ok).toBe(true);
  });
});
