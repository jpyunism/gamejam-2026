#!/usr/bin/env node
/*
 * Exporta el arte de un Arma o de un Actor: `npm run art:export -- plasma`.
 *
 * Existe para que el color del acento tenga una sola fuente. El emisivo vive en
 * WEAPONS[].color o en ENEMY[].accent (src/core/Constants.ts) y no en el binario, asi que
 * este script lo lee de ahi y se lo pasa a Blender (ADR 0022). Si no lo encuentra, falla:
 * es mejor un export roto que un modelo con el color equivocado.
 *
 *   npm run art:export -- <id> [--preview <ruta.png>]
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ICON = "256";

const argv = process.argv.slice(2);
const id = argv[0];
const previewAt = argv.indexOf("--preview");
const preview = previewAt >= 0 ? argv[previewAt + 1] : null;
if (id === undefined || id.startsWith("--")) {
  console.error("uso: npm run art:export -- <arma|actor> [--preview <ruta.png>]");
  process.exit(1);
}

const catalog = readFileSync(resolve(ROOT, "src/core/Constants.ts"), "utf8");

/** Cuerpo del bloque `export const NOMBRE = { ... } as const;` del catalogo. */
function block(name) {
  const start = catalog.indexOf("export const " + name + " = {");
  if (start < 0) return null;
  const end = catalog.indexOf("} as const;", start);
  return end < 0 ? null : catalog.slice(start, end);
}

/**
 * Cuerpo de una entrada del bloque. Se corta por lineas y no por regex: el catalogo tiene
 * comentarios y comillas que una expresion regular terminaria leyendo de mas.
 */
function entryOf(section, name) {
  if (section === null) return null;
  const lines = section.split("\n");
  const head = "  " + name + ": {";
  const start = lines.findIndex((line) => line.trimEnd() === head);
  if (start < 0) return null;
  const body = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    if (lines[index].trimEnd() === "  },") break;
    body.push(lines[index]);
  }
  return body.join("\n");
}

/** Color hexadecimal, sin el prefijo, del campo pedido. */
function colorOf(entry, field) {
  if (entry === null) return null;
  const at = entry.indexOf(field + ":");
  if (at < 0) return null;
  const hex = /0x([0-9a-fA-F]{6})/.exec(entry.slice(at + field.length + 1));
  return hex === null ? null : hex[1].toLowerCase();
}

const weaponColor = colorOf(entryOf(block("WEAPONS"), id), "color");
const actorAccent = colorOf(entryOf(block("ENEMY"), id), "accent");

let kind = null;
let color = null;
if (weaponColor !== null) {
  kind = "arma";
  color = weaponColor;
} else if (actorAccent !== null) {
  kind = "actor";
  // El Actor no lleva icono: el color solo viaja para que el preview salga con su acento.
  color = actorAccent;
}
if (kind === null) {
  console.error("no encontre " + id + " en WEAPONS ni en ENEMY (src/core/Constants.ts)");
  process.exit(1);
}

const blend = resolve(ROOT, "art/blender", id + ".blend");
if (!existsSync(blend)) {
  console.error("no existe " + blend + "; primero hay que modelarlo");
  process.exit(1);
}

const args = [
  "-b",
  "-P",
  resolve(ROOT, "art/blender/export.py"),
  "--",
  "--id", id,
  "--kind", kind,
  "--color", color,
  "--icon", ICON,
];
if (preview !== null) args.push("--preview", preview);

const blender = process.env.BLENDER ?? "blender";
const result = spawnSync(blender, args, { stdio: "inherit", cwd: ROOT });
if (result.error) {
  console.error("no se pudo ejecutar Blender (" + blender + "); se puede apuntar otro con BLENDER");
  process.exit(1);
}
process.exit(result.status ?? 1);