/** Acha cor escrita direto no código (hex, rgb(), hsl()...), fora dos comentários. */
export function findLooseColors(code: string): { line: number; text: string }[] {
  const found: { line: number; text: string }[] = [];
  const pattern = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch)\(/g;
  code.split("\n").forEach((text, index) => {
    // Comentário de linha e de bloco numa linha só não contam; id de elemento ("#motor") não é hex.
    const clean = text.replace(/\/\/.*$/, "").replace(/\/\*.*?\*\//g, "");
    for (const match of clean.matchAll(pattern)) {
      if (match[0].startsWith("#") && !/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(match[0])) continue;
      found.push({ line: index + 1, text: match[0] });
    }
  });
  return found;
}
