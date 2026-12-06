import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildRegistry } from "../packages/kit/src/registro.ts";
import { readRegistryInput, ROOT } from "./arquivos.ts";

// Gera dist/registro.json e copia os tema.css para o lado dele. O commit vem da CI (GITHUB_SHA).
const input = readRegistryInput();
const result = buildRegistry({ ...input, commit: process.env.GITHUB_SHA ?? null });
if (!result.ok) {
  for (const error of result.errors) console.error(error);
  process.exit(1);
}
const out = join(ROOT, "dist");
mkdirSync(out, { recursive: true });
for (const theme of result.value.themes) {
  mkdirSync(join(out, "temas", theme.id), { recursive: true });
  cpSync(join(ROOT, theme.css), join(out, theme.css));
}
writeFileSync(join(out, "registro.json"), `${JSON.stringify(result.value, null, 2)}\n`);
console.log(`registro.json: ${result.value.themes.length} tema(s), ${result.value.sets.length} conjunto(s)`);
