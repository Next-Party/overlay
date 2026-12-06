import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { RegistryInput } from "../packages/kit/src/registro.ts";

/** A raiz do repositório, a partir desta pasta. */
export const ROOT = join(import.meta.dirname, "..");

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as unknown;
  } catch (error) {
    return { erro: `JSON ilegível: ${(error as Error).message}` };
  }
}

/** Lê os temas de temas/<id>/ e as entradas de conjuntos/*.json, como estão no disco. */
export function readRegistryInput(root = ROOT): RegistryInput {
  const themesDir = join(root, "temas");
  const setsDir = join(root, "conjuntos");
  const themes = readdirSync(themesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => ({
      folder: name,
      json: readJson(join(themesDir, name, "tema.json")),
      css: existsSync(join(themesDir, name, "tema.css")) ? readFileSync(join(themesDir, name, "tema.css"), "utf8") : "",
    }));
  const sets = existsSync(setsDir)
    ? readdirSync(setsDir)
        .filter((file) => file.endsWith(".json"))
        .map((file) => ({ file, json: readJson(join(setsDir, file)) }))
    : [];
  return { themes, sets };
}
