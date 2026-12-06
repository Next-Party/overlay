import { describe, expect, it } from "vitest";
import { findLooseColors } from "./cores.ts";

describe("findLooseColors", () => {
  it("acha hex e funções de cor fora dos comentários", () => {
    expect(findLooseColors("a { color: #fff; }\nb { background: rgb(0 0 0 / 0.5) }")).toEqual([
      { line: 1, text: "#fff" },
      { line: 2, text: "rgb(" },
    ]);
    expect(findLooseColors("c { color: oklch(0.5 0.1 200) }")).toHaveLength(1);
  });

  it("ignora variável, comentário e id de elemento", () => {
    expect(findLooseColors("a { color: var(--overlay-text) } /* #fff */\n// rgb(0 0 0)\n#motor { } #app {}")).toEqual([]);
  });
});
