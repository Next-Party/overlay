import { describe, expect, it } from "vitest";
import { HostGate } from "./host-link.ts";

const parent = {};
const configure = { overlay: 1, type: "configure", panels: [], theme: {}, layout: null };
const mode = { overlay: 1, type: "mode", editing: true, hidden: false };

describe("HostGate", () => {
  it("o primeiro configure da janela-mãe fixa a origem do host", () => {
    const gate = new HostGate(null);
    // Antes do configure, nada mais vale.
    expect(gate.accept({ source: parent, origin: "https://host.example", data: mode }, parent)).toBeNull();
    expect(gate.accept({ source: parent, origin: "https://host.example", data: configure }, parent)).not.toBeNull();
    expect(gate.accept({ source: parent, origin: "https://outro.example", data: mode }, parent)).toBeNull();
    expect(gate.accept({ source: parent, origin: "https://host.example", data: mode }, parent)).not.toBeNull();
  });

  it("só a janela-mãe fala; sem janela-mãe, ninguém", () => {
    const gate = new HostGate(null);
    expect(gate.accept({ source: {}, origin: "https://host.example", data: configure }, parent)).toBeNull();
    expect(gate.accept({ source: null, origin: "https://host.example", data: configure }, null)).toBeNull();
  });

  it("com ?host=, só aquela origem pode configurar", () => {
    const gate = new HostGate("https://host.example");
    expect(gate.accept({ source: parent, origin: "https://intruso.example", data: configure }, parent)).toBeNull();
    expect(gate.accept({ source: parent, origin: "https://host.example", data: configure }, parent)).not.toBeNull();
  });

  it("antes da origem, só o ready sai; depois, tudo vai só para ela", () => {
    const gate = new HostGate(null);
    expect(gate.target({ type: "ready" })).toBe("*");
    expect(gate.target({ type: "layout", layout: "{}" })).toBeNull();
    gate.accept({ source: parent, origin: "https://host.example", data: configure }, parent);
    expect(gate.target({ type: "layout", layout: "{}" })).toBe("https://host.example");
    expect(new HostGate("https://host.example").target({ type: "ready" })).toBe("https://host.example");
  });
});
