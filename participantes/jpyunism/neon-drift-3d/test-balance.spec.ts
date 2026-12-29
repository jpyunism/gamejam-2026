import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { ARENA, WAVES, type WeaponId } from "./src/core/Constants";
import type { RunSnapshot } from "./src/core/RunState";
import { bootGame, readState } from "./test-helpers";

/*
 * Arnes de balance, no un caso de gameplay: corre partidas con Loadouts fijos y publica
 * una tabla de numeros para que un humano juzgue el tuning.
 *
 * El bot es determinista y no espera al reloj de pared: cada vuelta lee el snapshot, elige
 * al Hostil mas cercano, dispara y espera con waitForFunction a que avance el reloj DEL
 * JUEGO (RunSnapshot.elapsed). La Corrida se corta por vida o por tope de vueltas, asi que
 * el caso termina siempre.
 *
 * Lo que mide: bajas, segundos, vida minima, nivel y Oleada alcanzada por Loadout, con la
 * misma politica de bot para todos. Lo que no mide queda anotado al pie de la tabla.
 */

// Tres Corridas de 60 s de juego: sin GPU el reloj del juego avanza mas lento que el de
// pared (dt clampeado a LOOP.maxDelta), asi que el presupuesto se mide en minutos, no en
// segundos. El tope existe solo para que un cuelgue no deje el caso vivo para siempre.
test.describe.configure({ timeout: 900000 });

// Mismo encuadre de mundo que 1280x800 (la camara es ortografica y escala con el alto) con
// menos pixeles que sombrear: SwiftShader es el cuello de botella de una Corrida larga.
test.use({ viewport: { width: 960, height: 600 } });

/** Vueltas del bot por segundo de juego: un frame a 20 fps, tres a 60. */
const STEP_SECONDS = 0.05;
/** Tope de una Corrida, en segundos de juego. */
const CAP_SECONDS = 60;
/** Cada cuanto se refresca la decision de strafe: menos que esto y el bot tiembla. */
const MOVE_REFRESH_SECONDS = 0.6;
/** Cada cuanto se invierte el sentido de la orbita alrededor del Hostil. */
const ORBIT_HOLD_SECONDS = 3;
/** Cada cuanto se releva el Arma activa: sin esto solo se mediria la ranura 0. */
const SWAP_EVERY_SECONDS = 6;
/**
 * Control de Mejoras de Nivel. Con false el bot cierra cada Level-up sin Mejora: el Nivel
 * sube pero el Build queda vacio. Es la unica forma de que dos Loadouts se comparen por sus
 * Armas y no por las tres cartas que el azar les ofrecio (LevelUp.offer baraja con
 * Math.random y las Mejoras duran toda la Corrida). Poner true mide el juego real.
 */
const PICK_UPGRADES = false;
/**
 * Id que no existe en el catalogo de Mejoras. LevelUp.pick lo ignora y Game.pickPowerUp
 * igual cierra el Level-up: sirve para descongelar el bucle sin regalar nada.
 */
const NO_UPGRADE_ID = "__control-sin-mejora__";
/** Tope duro de vueltas: el caso no puede colgarse aunque el juego deje de publicar estado. */
const MAX_TURNS = Math.ceil(CAP_SECONDS / STEP_SECONDS) * 4;
/** Tiempo de pared maximo para que el reloj del juego avance una vuelta. */
const WAIT_TIMEOUT_MS = 20000;
/** Margen contra las paredes: un bot que se clava en el borde deja de disparar. */
const WALL_MARGIN = 7;

interface LoadoutSpec {
  label: string;
  weapons: [WeaponId, WeaponId];
}

/** Los cinco Weapons del catalogo repartidos en tres Loadouts. */
const LOADOUTS: LoadoutSpec[] = [
  { label: "plasma + pulse", weapons: ["plasma", "pulse"] },
  { label: "grenade + electric", weapons: ["grenade", "electric"] },
  { label: "flame + plasma", weapons: ["flame", "plasma"] },
];

type Outcome = "tope" | "muerte" | "atasco";

interface RunResult {
  label: string;
  outcome: Outcome;
  wave: number;
  seconds: number;
  kills: number;
  killsPerSecond: number;
  hp: number;
  maxHp: number;
  shield: number;
  minHp: number;
  minTotal: number;
  level: number;
  firstKill: number | null;
  aimLockedShare: number;
  picks: string[];
  weapons: { id: string; damage: number; cooldown: number; evolution: string | null }[];
  turns: number;
  wallSeconds: number;
}

interface TurnReport {
  state: RunSnapshot;
  target: { x: number; z: number } | null;
  aim: { x: number; y: number } | null;
  locked: boolean;
  picked: string | null;
}

/** Numero legible con coma decimal: la tabla la lee un humano. */
const fmt = (value: number, digits = 1): string => value.toFixed(digits).replace(".", ",");

/**
 * Una vuelta del bot: resuelve el Level-up si el bucle esta congelado, elige al Hostil mas
 * cercano y le dispara. Devuelve lo que hay que hacer desde Node (mover el mouse, strafear)
 * y el snapshot ya con las acciones aplicadas.
 */
const botTurn = (page: Page): Promise<TurnReport> =>
  page.evaluate(
    ({ pickUpgrades, noUpgradeId }) => {
      const debug = window.__NEON_DRIFT_DEBUG__;
      if (!debug) throw new Error("el juego no expuso __NEON_DRIFT_DEBUG__");
      const state = window.__NEON_DRIFT__;
      if (!state) throw new Error("el juego no publico estado");
      if (!state.alive) return { state, target: null, aim: null, locked: false, picked: null };

      // El Level-up congela el bucle: sin cerrarlo el reloj del juego no vuelve a avanzar.
      if (state.levelingUp) {
        const card = debug.offer()[0];
        // El control cierra el Level-up con un id que el catalogo ignora: Nivel si, Mejoras no.
        const picked = pickUpgrades && card !== undefined ? card.id : noUpgradeId;
        debug.pickPowerUp(picked);
        return {
          state: window.__NEON_DRIFT__ ?? state,
          target: null,
          aim: null,
          locked: false,
          picked,
        };
      }

      const locked = debug.aimLocked();
      const enemies = debug.enemies();
      if (enemies.length === 0) return { state, target: null, aim: null, locked, picked: null };

      let best = enemies[0];
      let bestDistance = Infinity;
      for (const enemy of enemies) {
        const distance = Math.hypot(enemy.x - state.playerX, enemy.z - state.playerZ);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = enemy;
        }
      }
      // El disparo del bot sale en el acto hacia el Hostil mas cercano; el auto-fire cubre
      // las vueltas intermedias mientras el puntero queda encima del Enemigo.
      debug.fireAt(best.x, best.z);
      const screen = debug.enemyRimPoint(best.kind);
      return {
        state: window.__NEON_DRIFT__ ?? state,
        target: { x: best.x, z: best.z },
        aim: screen,
        locked,
        picked: null,
      };
    },
    { pickUpgrades: PICK_UPGRADES, noUpgradeId: NO_UPGRADE_ID },
  );

/**
 * Kiting: orbita alrededor del Hostil mas cercano y deriva en contra suya, con repulsion de
 * paredes. El apuntado es independiente de la marcha, asi que moverse en circulos no apaga
 * el fuego. Devuelve las teclas que hay que tener apretadas.
 */
function chooseKeys(state: RunSnapshot, target: { x: number; z: number } | null, orbit: number): string[] {
  let vx = 0;
  let vz = 0;
  if (target !== null) {
    const dx = target.x - state.playerX;
    const dz = target.z - state.playerZ;
    const distance = Math.hypot(dx, dz) || 1;
    const awayX = -dx / distance;
    const awayZ = -dz / distance;
    // Tangente (orbit) + componente de huida: mantiene la distancia sin quedarse quieto.
    vx = -awayZ * orbit * 0.85 + awayX * 0.5;
    vz = awayX * orbit * 0.85 + awayZ * 0.5;
  }
  const limitX = ARENA.width / 2 - WALL_MARGIN;
  const limitZ = ARENA.depth / 2 - WALL_MARGIN;
  if (state.playerX > limitX) vx -= 1.2;
  if (state.playerX < -limitX) vx += 1.2;
  if (state.playerZ > limitZ) vz -= 1.2;
  if (state.playerZ < -limitZ) vz += 1.2;

  const magnitude = Math.max(Math.abs(vx), Math.abs(vz));
  if (magnitude < 1e-3) return [];
  const threshold = magnitude * 0.35;
  const keys: string[] = [];
  if (vz <= -threshold) keys.push("KeyW");
  else if (vz >= threshold) keys.push("KeyS");
  if (vx <= -threshold) keys.push("KeyA");
  else if (vx >= threshold) keys.push("KeyD");
  return keys;
}

/** Aprieta y suelta solo las teclas que cambiaron: el teclado no se martilla por vuelta. */
async function pressKeys(page: Page, held: string[], wanted: string[]): Promise<void> {
  for (const key of held) {
    if (!wanted.includes(key)) await page.keyboard.up(key);
  }
  for (const key of wanted) {
    if (!held.includes(key)) await page.keyboard.down(key);
  }
}

/** Corre una partida completa con un Loadout fijo y devuelve sus numeros. */
async function playLoadout(page: Page, spec: LoadoutSpec): Promise<RunResult> {
  const wallStart = Date.now();
  await page.evaluate((weapons) => {
    window.__NEON_DRIFT_DEBUG__!.start(weapons as [string, string]);
  }, spec.weapons);
  await page.waitForFunction(() => window.__NEON_DRIFT__?.alive === true, null, { timeout: 10000 });
  // Apuntar ya dispara: es el ajuste con el que se juega por defecto.
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.autoFire(true));

  const view = page.viewportSize() ?? { width: 960, height: 600 };
  let outcome: Outcome = "atasco";
  let state = await readState(page);
  let held: string[] = [];
  let orbit = 1;
  let nextOrbitAt = ORBIT_HOLD_SECONDS;
  let nextMoveAt = 0;
  let nextSwapAt = SWAP_EVERY_SECONDS;
  let firstKill: number | null = null;
  let lockedTurns = 0;
  let turns = 0;
  // La vida final no dice nada si el Escudo se recarga: el peor momento si.
  let minHp = state.hp;
  let minTotal = state.hp + state.shield;
  const picks: string[] = [];

  try {
    for (;;) {
      if (turns >= MAX_TURNS) {
        outcome = "atasco";
        break;
      }
      turns += 1;

      const report = await botTurn(page);
      state = report.state;
      if (report.locked) lockedTurns += 1;
      if (report.picked !== null) picks.push(report.picked);
      if (firstKill === null && state.kills > 0) firstKill = state.elapsed;
      minHp = Math.min(minHp, state.hp);
      minTotal = Math.min(minTotal, state.hp + state.shield);
      if (!state.alive) {
        outcome = "muerte";
        break;
      }
      if (state.elapsed >= CAP_SECONDS) {
        outcome = "tope";
        break;
      }

      // Relevo de Arma: sin esto solo se mediria la ranura 0 del Loadout.
      if (state.elapsed >= nextSwapAt) {
        await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.swapWeapon());
        nextSwapAt += SWAP_EVERY_SECONDS;
      }

      // El puntero va encima del Enemigo: es lo que hace que el auto-fire enganche.
      if (report.aim !== null) {
        const x = Math.max(1, Math.min(view.width - 2, report.aim.x));
        const y = Math.max(1, Math.min(view.height - 2, report.aim.y));
        await page.mouse.move(x, y);
      }

      if (state.elapsed >= nextOrbitAt) {
        orbit = orbit === 1 ? -1 : 1;
        nextOrbitAt += ORBIT_HOLD_SECONDS;
      }
      if (state.elapsed >= nextMoveAt) {
        nextMoveAt = state.elapsed + MOVE_REFRESH_SECONDS;
        const wanted = chooseKeys(state, report.target, orbit);
        await pressKeys(page, held, wanted);
        held = wanted;
      }

      // La unica espera del caso: el reloj DEL JUEGO, nunca un sleep de pared.
      const next = state.elapsed + STEP_SECONDS;
      const advanced = await page
        .waitForFunction(
          (seconds: number) => {
            const snapshot = window.__NEON_DRIFT__;
            return (
              snapshot !== undefined &&
              (snapshot.elapsed >= seconds || !snapshot.alive || snapshot.levelingUp)
            );
          },
          next,
          { timeout: WAIT_TIMEOUT_MS },
        )
        .then(() => true)
        .catch((error: unknown) => {
          // Un timeout es el unico cuelgue esperable; un crash de la pagina tiene que verse.
          if (error instanceof Error && error.name === "TimeoutError") return false;
          throw error;
        });
      if (!advanced) {
        outcome = "atasco";
        break;
      }
    }
  } finally {
    await pressKeys(page, held, []);
  }

  const final = await readState(page);
  const weapons = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.weapons());
  return {
    label: spec.label,
    outcome,
    wave: final.wave,
    seconds: final.elapsed,
    kills: final.kills,
    killsPerSecond: final.elapsed > 0 ? final.kills / final.elapsed : 0,
    hp: final.hp,
    maxHp: final.maxHp,
    shield: final.shield,
    minHp,
    minTotal,
    level: final.level,
    firstKill,
    aimLockedShare: turns === 0 ? 0 : lockedTurns / turns,
    picks,
    weapons,
    turns,
    wallSeconds: (Date.now() - wallStart) / 1000,
  };
}

/** Tabla legible: es el entregable del arnes. */
function printReport(results: RunResult[]): void {
  const header = ["Loadout", "Fin", "Oleada", "Seg", "Bajas", "Bajas/s", "Vida min", "Vida+Esc min", "Nivel", "1a baja", "Iman"];
  const rows = results.map((result) => [
    result.label,
    result.outcome,
    String(result.wave),
    fmt(result.seconds),
    String(result.kills),
    fmt(result.killsPerSecond, 2),
    String(Math.round(result.minHp)),
    String(Math.round(result.minTotal)),
    String(result.level),
    result.firstKill === null ? "-" : fmt(result.firstKill) + " s",
    `${Math.round(result.aimLockedShare * 100)}%`,
  ]);
  const widths = header.map((title, index) =>
    Math.max(title.length, ...rows.map((row) => row[index].length)),
  );
  const format = (cells: string[]): string =>
    cells
      .map((cell, index) => (index === 0 ? cell.padEnd(widths[index]) : cell.padStart(widths[index])))
      .join("  ");

  console.log("");
  console.log("== BALANCE DE LOADOUTS - NEON DRIFT 3D ==");
  console.log(
    "Bot: autoFire ON, apunta al Hostil mas cercano cada " +
      fmt(STEP_SECONDS, 2) +
      " s de juego, orbita con WASD cada " +
      fmt(ORBIT_HOLD_SECONDS, 0) +
      " s, releva Arma cada " +
      fmt(SWAP_EVERY_SECONDS, 0) +
      " s. Tope: " +
      fmt(CAP_SECONDS, 0) +
      " s de juego por Corrida. Viewport 960x600 (mismo encuadre de mundo que 1280x800).",
  );
  console.log(
    "Mejoras de Nivel: " +
      (PICK_UPGRADES
        ? "se toman (juego real)."
        : "CONTROL apagado: el Nivel sube sin Mejoras, para comparar Loadouts y no el azar de las cartas."),
  );
  console.log("");
  console.log(format(header));
  console.log(widths.map((width) => "-".repeat(width)).join("  "));
  for (const row of rows) console.log(format(row));
  console.log("");
  console.log("Detalle por Corrida");
  for (const result of results) {
    const weapons = result.weapons
      .map(
        (weapon) =>
          `${weapon.id} ${fmt(weapon.damage)} dmg / ${fmt(weapon.cooldown, 2)} s` +
          (weapon.evolution === null ? "" : " evo " + weapon.evolution),
      )
      .join("  |  ");
    const upgrades = PICK_UPGRADES ? result.picks.join(", ") : "control (sin Mejoras)";
    console.log(
      `- ${result.label}: cierra en ${Math.round(result.hp)}/${Math.round(result.maxHp)} de vida y ` +
        `${Math.round(result.shield)} de Escudo con ${weapons}. Mejoras: ${upgrades || "ninguna"}. ` +
        `${result.turns} vueltas del bot, ${fmt(result.wallSeconds)} s de pared.`,
    );
  }
  console.log("");
  console.log("Notas");
  console.log(
    "- La Oleada no mide habilidad en este build: WaveManager la sube con un reloj (primera Horda a los " +
      WAVES.firstHordeDelay +
      " s y despues cada " +
      WAVES.hordeEvery +
      " s), asi que dos Corridas que llegan al tope muestran la misma Oleada por construccion.",
  );
  console.log(
    "- Con PICK_UPGRADES en false la Corrida mide Armas y supervivencia, no la progresion de Mejoras. " +
      "Con true cada Corrida recibe cartas aleatorias (LevelUp.offer baraja con Math.random) y la " +
      "comparacion entre Loadouts mide el azar de esas cartas.",
  );
  console.log(
    "- Bajas mide punteria y cadencia reales del bot (fireAt cada vuelta + auto-fire entre vueltas, " +
      "relevo de Arma cada " +
      fmt(SWAP_EVERY_SECONDS, 0) +
      " s), no el DPS puro del catalogo: un Arma de area cobra en grupos.",
  );
}

test("el balance de los Loadouts se puede leer en una tabla de numeros", async ({ page }) => {
  // El caso no puede ensuciar la consola: cualquier error de pagina es un fallo.
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push("pageerror: " + String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push("console: " + message.text());
  });

  await bootGame(page);

  const results: RunResult[] = [];
  for (const [index, spec] of LOADOUTS.entries()) {
    const result = await playLoadout(page, spec);
    results.push(result);
    console.log(
      `[balance] corrida ${index + 1}/${LOADOUTS.length} ${result.label}: ` +
        `${result.outcome}, ${fmt(result.seconds)} s de juego, ${result.kills} bajas, Oleada ${result.wave}, ` +
        `vida min ${Math.round(result.minHp)}, ${fmt(result.wallSeconds)} s de pared`,
    );
  }

  printReport(results);

  // Vara del caso: el arnes corre y mide. El tuning lo juzga un humano con la tabla.
  expect(errors).toEqual([]);
  expect(results.length).toBe(LOADOUTS.length);
  expect(results.some((result) => result.kills > 0)).toBe(true);
  for (const result of results) {
    expect(result.outcome, `${result.label} dejo el bucle congelado`).not.toBe("atasco");
    expect(Number.isFinite(result.seconds)).toBe(true);
    expect(result.seconds).toBeGreaterThan(0);
    expect(result.wave).toBeGreaterThanOrEqual(1);
    expect(result.level).toBeGreaterThanOrEqual(1);
    expect(result.kills).toBeGreaterThanOrEqual(0);
    expect(result.minHp).toBeGreaterThanOrEqual(0);
    expect(result.minHp).toBeLessThanOrEqual(result.maxHp);
    expect(result.minTotal).toBeLessThanOrEqual(result.maxHp + result.maxHp);
  }
});
