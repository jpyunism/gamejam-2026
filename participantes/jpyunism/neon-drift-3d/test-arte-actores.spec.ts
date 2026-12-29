import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readState, startRun } from "./test-helpers";

/*
 * Contrato del arte de los Actores (ADR 0023). El pipeline es el mismo que el de las
 * Armas -un `.blend` por actor, un comando que emite el GLB y la fila del manifiesto con
 * los hashes-, pero el contrato cambia donde el Actor es distinto: se mide por su dimension
 * mayor y apoya la base, porque el juego lo posa sobre el piso de la Arena.
 *
 * El caso de navegador es el que importa: prueba que el Chaser dibuja su arte propio y que
 * los otros tres siguen con el pack. Sin eso, el pipeline seria un archivo lindo que nadie
 * carga.
 */

/** Los cuatro roles del Contrato de material (HullMaterials.materialRole). */
const ROLES = ["accent", "dark", "plate", "trim"];

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)));
const ART_DIR = join(ROOT, "public", "models", "actores");

interface ActorEntry {
  blendSha256: string;
  glbSha256: string;
  largo: number;
  materiales: string[];
}

function sha256(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function glbDocument(path: string): Record<string, any> {
  const buffer = readFileSync(path);
  expect(buffer.readUInt32LE(0), "el GLB no empieza con el magic de glTF").toBe(0x46546c67);
  const length = buffer.readUInt32LE(12);
  expect(buffer.readUInt32LE(16), "el primer chunk no es JSON").toBe(0x4e4f534a);
  return JSON.parse(buffer.subarray(20, 20 + length).toString("utf8"));
}

function bounds(document: Record<string, any>): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of document.meshes ?? []) {
    for (const primitive of mesh.primitives ?? []) {
      const accessor = document.accessors?.[primitive.attributes?.POSITION];
      if (!accessor?.min || !accessor?.max) continue;
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], accessor.min[axis]);
        max[axis] = Math.max(max[axis], accessor.max[axis]);
      }
    }
  }
  return { min, max };
}

test("el manifiesto de actores corresponde a su .blend y a sus artefactos", () => {
  const path = join(ART_DIR, "manifest.json");
  expect(existsSync(path), "falta el manifiesto del arte de Actores").toBe(true);
  const manifest = JSON.parse(readFileSync(path, "utf8")) as { actores: Record<string, ActorEntry> };
  const ids = Object.keys(manifest.actores);
  expect(ids.length, "el manifiesto no declara ningun Actor").toBeGreaterThan(0);

  for (const id of ids) {
    const entry = manifest.actores[id];
    const blend = join(ROOT, "art", "blender", id + ".blend");
    expect(existsSync(blend), `falta el .blend de ${id}`).toBe(true);
    expect(sha256(blend), `el manifiesto de ${id} no corresponde a su .blend`).toBe(entry.blendSha256);
    expect(sha256(join(ART_DIR, id + ".glb"))).toBe(entry.glbSha256);
  }
});

test("el GLB del actor usa el contrato, mide uno y apoya la base", () => {
  const manifest = JSON.parse(readFileSync(join(ART_DIR, "manifest.json"), "utf8")) as {
    actores: Record<string, ActorEntry>;
  };
  for (const [id, entry] of Object.entries(manifest.actores)) {
    const document = glbDocument(join(ART_DIR, id + ".glb"));
    const names = (document.materials ?? []).map((material: { name?: string }) =>
      String(material.name ?? "").toLowerCase(),
    );
    expect(names.slice().sort(), `materiales fuera del contrato en ${id}`).toEqual(ROLES);
    expect(entry.materiales.slice().sort()).toEqual(ROLES);

    const { min, max } = bounds(document);
    // Dimension mayor de un metro, centrado en X y Z, y base en Y=0: el juego escala por el
    // radio del collider y apoya el Modelo sobre el piso de la Arena.
    expect(Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]), `el GLB de ${id} no mide uno`).toBeCloseTo(1, 2);
    expect(min[1], `el GLB de ${id} no apoya la base en el piso`).toBeCloseTo(0, 2);
    expect(Math.abs(max[0] + min[0]), `el GLB de ${id} no esta centrado en X`).toBeLessThan(0.01);
    expect(Math.abs(max[2] + min[2]), `el GLB de ${id} no esta centrado en Z`).toBeLessThan(0.01);
  }
});

test("el Chaser dibuja su arte propio y los otros tres siguen con el pack", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push("pageerror: " + String(error)));

  await startRun(page);

  const art = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.actorArt());
  expect(art.chaser).toBe("propio");
  expect(art.shooter).toBe("kenney");
  expect(art.tank).toBe("kenney");

  // El modelo propio tiene que usarse de verdad: tres Enemigos de cada clase, todos con malla.
  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.clearEnemies();
    for (const kind of ["chaser", "shooter", "tank"]) debug.spawnEnemy(kind);
  });
  await page.waitForFunction(
    () => {
      const status = window.__NEON_DRIFT_DEBUG__!.artStatus();
      return status.enemies >= 3 && status.enemiesWithModel === status.enemies;
    },
    null,
    { timeout: 8000 },
  );
  const state = await readState(page);
  expect(state.hp).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});