import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { validateManifest } from "../packages/kit/src/manifesto.ts";
import { buildRegistry } from "../packages/kit/src/registro.ts";
import { readRegistryInput, ROOT } from "./arquivos.ts";
import { findLooseColors } from "./cores.ts";

// O que a CI confere além do lint e dos testes: temas, conjuntos, manifestos e nenhuma cor solta no código.
const errors: string[] = [];

const registry = buildRegistry(readRegistryInput());
if (!registry.ok) errors.push(...registry.errors);

function files(dir: string, test: (name: string) => boolean): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === "node_modules" || name === "dist") return [];
    return statSync(path).isDirectory() ? files(path, test) : test(name) ? [path] : [];
  });
}

for (const path of files(join(ROOT, "apps"), (name) => name === "manifesto.json")) {
  const result = validateManifest(JSON.parse(readFileSync(path, "utf8")));
  if (!result.ok) errors.push(...result.errors.map((error) => `${relative(ROOT, path)}: ${error}`));
}

// Cor só nos temas: o motor, o kit e os exemplos usam var(--…).
for (const dir of ["packages", "apps"]) {
  for (const path of files(join(ROOT, dir), (name) => /\.(css|ts|tsx|html)$/.test(name) && !name.endsWith(".test.ts"))) {
    for (const found of findLooseColors(readFileSync(path, "utf8"))) errors.push(`${relative(ROOT, path)}:${found.line}: cor solta "${found.text}"; use uma variável do tema`);
  }
}

if (errors.length > 0) {
  for (const error of errors) console.error(error);
  process.exit(1);
}
console.log("temas, conjuntos, manifestos e cores: ok");
