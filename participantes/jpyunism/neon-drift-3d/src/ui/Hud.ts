import "./ui.css";
import type { RunSnapshot } from "../core/RunState";
import "./hud-art.css";
import { COMBO, WEAPONS } from "../core/Constants";
import type { WeaponId } from "../core/Constants";
import { weaponArtUrl } from "../world/WeaponArt";
import { el, mount, setText, setWidthPercent, stack, withId } from "./dom";

export interface HudActions {
  onSwapWeapon(): void;
  onToggleMute(): void;
}

/** El HUD tiene dos armados: el de escritorio y el compacto de dedo (ADR 0024). */
export interface HudOptions {
  /** true en tactil: una columna fina arriba a la izquierda y las ranuras como iconos. */
  compact?: boolean;
  /** true solo con dedo: las ranuras pasan a ser de lectura y no hay boton de audio. */
  touch?: boolean;
}

/** Piso del pico de cooldown: evita dividir por cero en la primera espera. */
const COOLDOWN_PEAK_MIN = 0.05;
/** Por frame: el pico viejo se olvida y la barra no queda clavada. */
const COOLDOWN_PEAK_DECAY = 0.99;
/** Ranuras de arma del loadout. */
const SLOT_COUNT = 2;
/** Fichas de Mejora que se muestran a la vez: las de rango mas alto primero. */
const BUFF_SLOTS = 6;
/** En tactil la columna no tiene altura para todas: las que se apagan se ven igual. */
const BUFF_SLOTS_TOUCH = 3;
/** Debajo de esta fraccion la ficha avisa que se esta apagando. */
const BUFF_EXPIRING_RATIO = 0.25;
/** Pips de la Oleada: el original dibuja seis. */
const PIP_COUNT = 6;

/** Ficha de una Mejora en la bandeja de build. */
interface BuffRow {
  root: HTMLElement;
  fill: HTMLElement;
  name: HTMLElement;
}

/**
 * Arma del catalogo por nombre visible. El RunSnapshot publica el nombre del Arma en la
 * ranura, no su id: el id es cosa del catalogo y el snapshot es lo que lee el gate.
 */
const WEAPON_BY_NAME = new Map<string, WeaponId>(
  (Object.keys(WEAPONS) as WeaponId[]).map((id) => [WEAPONS[id].name, id]),
);

/** Porcentaje 0-100 de value sobre max, tolerante a max 0. */
function percent(value: number, max: number): number {
  if (!(max > 0)) return 0;
  return Math.min(100, Math.max(0, (value / max) * 100));
}

/** Porcentaje de recarga ya cumplida: a diferencia de una barra de vida, se llena. */
function readyFraction(remaining: number, total: number): number {
  return 100 - percent(remaining, total);
}

/** Barra con su relleno: devuelve el track y el nodo que se mueve. */
function bar(fillId: string, fillClass: string, trackClass = ""): [HTMLElement, HTMLElement] {
  const track = el("div", ("hud-bar " + trackClass).trim());
  const fill = withId("div", fillId, "hud-fill " + fillClass);
  track.append(fill);
  return [track, fill];
}

/**
 * Panel con el chrome medido del original: placa de acento, cara interior y el glow en
 * un nodo aparte. El glow no puede vivir en el panel: el `clip-path` de la esquina
 * cortada recortaria su propia sombra, asi que el filtro va en un nieto sin clip.
 */
function chrome(panelClass: string, shapeClass: string): { box: HTMLElement; body: HTMLElement } {
  const box = el("div", ("hud-panel " + panelClass + " " + shapeClass).trim());
  const body = el("div", "hud-body");
  box.append(el("span", "hud-glow"), body);
  return { box, body };
}

/**
 * Capa de informacion de un Run con la composicion del original 2D: identidad y signos
 * vitales arriba a la izquierda, Oleada al centro, chatarra y Nivel a la derecha, las
 * bandejas tacticas en la columna izquierda y las ranuras de Arma abajo.
 *
 * Todo se lee de un vistazo con la camara al centro, asi que nada tapa al Jugador. En
 * tactil el armado cambia (ADR 0024): las esquinas de abajo son de los pulgares y la
 * columna de arriba a la izquierda lleva vida, contadores, nivel, Horda y Mejoras.
 */
export class Hud {
  private readonly root: HTMLElement;
  private readonly hpFill: HTMLElement;
  private readonly hpText: HTMLElement;
  private readonly shieldFill: HTMLElement;
  private readonly shieldText: HTMLElement;
  private readonly xpFill: HTMLElement;
  private readonly xpText: HTMLElement;
  private readonly coins: HTMLElement;
  private readonly wave: HTMLElement;
  private readonly kills: HTMLElement;
  private readonly level: HTMLElement;
  private readonly audio: HTMLButtonElement;
  private readonly pips: HTMLElement[];
  private readonly slots: HTMLElement[] = [];
  private readonly slotNames: HTMLElement[] = [];
  private readonly slotStates: HTMLElement[] = [];
  private readonly slotArts: HTMLImageElement[] = [];
  private readonly slotCooldowns: HTMLElement[] = [];
  /** Cooldown maximo visto por ranura: la barra se escala contra el. */
  private readonly cooldownPeaks: number[] = [];
  private readonly buffRows: BuffRow[] = [];
  private readonly buildTitle: HTMLElement;
  private readonly horde: HTMLElement;
  private readonly hordeFill: HTMLElement;
  private readonly combo: HTMLElement;
  private readonly comboFill: HTMLElement | null;
  private readonly driftText: HTMLElement | null;
  private readonly swapText: HTMLElement | null;
  /** En tactil la bandeja de movilidad no se arma: los botones ya la cuentan. */
  private readonly dashFill: HTMLElement | null;
  private readonly swapFill: HTMLElement | null;

  constructor(actions: HudActions, options: HudOptions = {}) {
    const compact = options.compact === true;
    const touch = options.touch === true;
    const root = withId("div", "hud");
    if (compact) root.dataset["variant"] = "compact";
    root.dataset["touch"] = touch ? "true" : "false";

    // --- Panel superior izquierdo: identidad, VIDA y ESCUDO.
    const [hpTrack, hpFill] = bar("hud-hp", "hud-fill--hp");
    const hpText = withId("span", "hud-hp-text", "hud-value");
    const hpRow = stack(
      "hud-metric hud-metric--hp",
      el("span", "hud-label", "VIDA"),
      hpTrack,
      hpText,
    );
    const [shieldTrack, shieldFill] = bar("hud-shield", "hud-fill--shield");
    const shieldText = withId("span", "hud-shield-text", "hud-value");
    const shieldRow = stack(
      "hud-metric hud-metric--shield",
      el("span", "hud-label", "ESCUDO"),
      shieldTrack,
      shieldText,
    );
    const statusPanel = chrome("hud-panel--status", "hud-shape-a");
    statusPanel.body.append(
      stack(
        "hud-head",
        el("span", "hud-callsign", "VANGUARD // MK-II"),
        el("span", "hud-sector", "SECTOR 09"),
      ),
      stack("hud-metrics", hpRow, shieldRow),
    );

    // --- Bloque central: Oleada, pips y Horda.
    const wave = withId("strong", "hud-wave", "hud-wave-num");
    const waveLabel = el("span", "hud-wave-label", "OLEADA");
    const pips = el("div", "hud-pips");
    const pipNodes: HTMLElement[] = [];
    for (let index = 0; index < PIP_COUNT; index += 1) {
      const pip = el("span", "hud-pip");
      pipNodes.push(pip);
      pips.append(pip);
    }
    const [hordeTrack, hordeFill] = bar("hud-horde-fill", "hud-fill--horde", "hud-bar--horde");
    const horde = withId("span", "hud-horde", "hud-horde");
    horde.hidden = true;

    // --- Panel superior derecho: chatarra, Nivel y Experiencia.
    const coins = withId("span", "hud-coins", "hud-coins-value");
    const coinsLabel = el("span", "hud-coins-label", "CHATARRA");
    const level = withId("span", "hud-level", "hud-level-value");
    const xpText = withId("span", "hud-xp-text", "hud-xp-value");
    const [xpTrack, xpFill] = bar("hud-xp", "hud-fill--xp", "hud-bar--xp");
    const levelPanel = chrome("hud-panel--level", "hud-shape-b");

    // --- Bandeja de movilidad: Esquiva y Relevo, con su espera a la vista.
    const driftText = el("span", "hud-tray-label hud-drift", "Drift listo");
    const swapText = el("span", "hud-tray-label hud-swap", "Relevo listo");
    const [dashTrack, dashFill] = bar("hud-dash", "hud-fill--drift", "hud-bar--tray");
    const [swapTrack, swapFill] = bar("hud-swap", "hud-fill--swap", "hud-bar--tray");
    const mobilityPanel = chrome("hud-panel--mobility", "hud-shape-tray");

    // --- Bandeja de build: las Mejoras activas como fichas con barra.
    const buffs = withId("div", "hud-buffs", "hud-buffs");
    const buffSlots = compact ? BUFF_SLOTS_TOUCH : BUFF_SLOTS;
    for (let index = 0; index < buffSlots; index += 1) {
      const name = el("span", "hud-buff-name");
      const fill = el("div", "hud-buff-fill");
      const track = el("div", "hud-buff-bar");
      track.append(fill);
      const row = el("div", "hud-buff");
      row.hidden = true;
      row.append(name, track);
      buffs.append(row);
      this.buffRows.push({ root: row, fill, name });
    }
    const buildTitle = el("div", "hud-build-title", "MEJORAS");
    const buildPanel = chrome("hud-panel--build", "hud-shape-tray");
    buildPanel.body.append(buildTitle, buffs);

    // --- Bandeja de estado: la Racha y su ventana.
    const combo = withId("span", "hud-combo", "hud-tray-label hud-combo");
    const kills = withId("span", "hud-kills", "hud-kills-value");
    const killsWrap = stack("hud-kills-wrap", el("span", "hud-tray-label", "BAJAS"), kills);
    const [comboTrack, comboFill] = bar("hud-combo-fill", "hud-fill--combo", "hud-bar--combo");
    const statePanel = chrome("hud-panel--state", "hud-shape-tray");

    // --- Ranuras de Arma: el unico blanco del HUD que come clics.
    const slots = withId("div", "hud-slots", "hud-slots");
    for (let index = 0; index < SLOT_COUNT; index += 1) {
      const name = el("span", "hud-slot-name", "Ranura libre");
      const state = el("span", "hud-slot-state", "RESERVA");
      const key = el("span", "hud-slot-key");
      key.append(
        el("span", "hud-slot-keynum", "[" + String(index + 1) + "]"),
        el("span", "hud-slot-keyword", "ARMA"),
        state,
      );
      const cooldown = el("span", "cooldown");
      const ready = el("span", "hud-slot-cd");
      ready.append(cooldown);
      // Arte del Arma: el icono de Blender de cada Arma (ADR 0022). Sin icono queda
      // oculto y la ranura sigue siendo el texto de siempre.
      const art = el("img", "hud-slot-art");
      art.alt = "";
      art.hidden = true;
      const shape = compact ? "hud-slot hud-slot--icon" : "hud-slot";
      const tail = index === 1 ? " hud-slot--second" : "";
      const slotClass = shape + " hud-panel hud-shape-slot" + tail;
      // En tactil la ranura es un icono de lectura: el cambio de Arma vive en el boton
      // del pulgar derecho, lejos del stick izquierdo (ADR 0024).
      const slot = touch
        ? withId("div", "hud-slot-" + index, slotClass)
        : withId("button", "hud-slot-" + index, slotClass);
      if (slot instanceof HTMLButtonElement) {
        slot.type = "button";
        slot.title = "Q cambia de arma";
        slot.addEventListener("click", () => actions.onSwapWeapon());
      }
      slot.append(el("span", "hud-glow"), key, art, name, ready);
      slots.append(slot);
      this.slots.push(slot);
      this.slotNames.push(name);
      this.slotStates.push(state);
      this.slotArts.push(art);
      this.slotCooldowns.push(cooldown);
      this.cooldownPeaks.push(COOLDOWN_PEAK_MIN);
    }

    const audio = withId("button", "hud-audio", "hud-audio");
    audio.type = "button";
    audio.textContent = "M sonido on";
    audio.title = "M silencia la musica y los efectos";
    audio.addEventListener("click", () => actions.onToggleMute());

    /** Contador compacto: etiqueta y numero en una ficha fina. */
    const counter = (label: string, value: HTMLElement): HTMLElement =>
      stack("hud-panel hud-panel--counter hud-shape-tray", el("span", "hud-label", label), value);

    if (compact) {
      // Una sola columna arriba a la izquierda: vida y escudo, contadores, nivel, Horda,
      // Racha y Mejoras. Las ranuras quedan a la derecha, chiquitas y sin texto.
      levelPanel.body.append(stack("hud-levelrow", level, xpText), xpTrack);
      const counters = stack(
        "hud-row hud-row--counters",
        counter("OLEADA", wave),
        counter("BAJAS", kills),
        counter("CHATARRA", coins),
      );
      const topLeft = stack(
        "hud-corner hud-corner--tl hud-corner--compact",
        statusPanel.box,
        counters,
        levelPanel.box,
        stack("hud-horde-row", hordeTrack, horde),
        // La Racha, en una ficha como los contadores: la bandeja de estado no entra.
        stack("hud-panel hud-panel--counter hud-shape-tray", combo),
        buildPanel.box,
      );
      const topRight = stack("hud-corner hud-corner--tr hud-corner--slots", slots);
      // Sin dedo el audio y el cambio de Arma siguen siendo botones: la ventana es
      // angosta, no un telefono, y la persona tiene mouse.
      if (!touch) topRight.append(audio);
      root.append(topLeft, topRight);
      this.dashFill = null;
      this.swapFill = null;
      this.comboFill = null;
      this.driftText = null;
      this.swapText = null;
    } else {
      // Escritorio: la composicion del original, con cada bloque en su esquina.
      levelPanel.body.append(
        stack("hud-coins-row", coins, coinsLabel),
        stack("hud-levelrow", level, xpText),
        xpTrack,
      );
      mobilityPanel.body.append(
        stack("hud-tray-head", driftText, swapText),
        stack("hud-tray-bars", dashTrack, swapTrack),
      );
      statePanel.body.append(stack("hud-tray-head", combo, killsWrap), comboTrack);

      const center = stack(
        "hud-row hud-row--counters",
        stack("hud-wave", waveLabel, wave),
        pips,
        hordeTrack,
        horde,
      );
      const topLeft = stack("hud-corner hud-corner--tl", statusPanel.box, mobilityPanel.box, buildPanel.box);
      const topRight = stack("hud-corner hud-corner--tr", levelPanel.box);
      const bottomLeft = stack("hud-corner hud-corner--bl", slots);
      const bottomCenter = stack("hud-corner hud-corner--bc", statePanel.box);
      const bottomRight = stack("hud-corner hud-corner--br", audio);
      root.append(topLeft, center, topRight, bottomLeft, bottomCenter, bottomRight);
      this.dashFill = dashFill;
      this.swapFill = swapFill;
      this.comboFill = comboFill;
      this.driftText = driftText;
      this.swapText = swapText;
    }

    mount(root);

    this.root = root;
    this.hpFill = hpFill;
    this.shieldFill = shieldFill;
    this.hpText = hpText;
    this.shieldText = shieldText;
    this.xpFill = xpFill;
    this.xpText = xpText;
    this.coins = coins;
    this.wave = wave;
    this.kills = kills;
    this.level = level;
    this.audio = audio;
    this.horde = horde;
    this.hordeFill = hordeFill;
    this.combo = combo;
    this.buildTitle = buildTitle;
    this.pips = pipNodes;
  }

  update(snapshot: RunSnapshot): void {
    setWidthPercent(this.hpFill, percent(snapshot.hp, snapshot.maxHp));
    setWidthPercent(this.shieldFill, percent(snapshot.shield, snapshot.maxShield));
    setText(this.hpText, Math.max(0, Math.ceil(snapshot.hp)) + " / " + Math.round(snapshot.maxHp));
    setText(this.shieldText, Math.max(0, Math.ceil(snapshot.shield)) + " / " + Math.round(snapshot.maxShield));
    setWidthPercent(this.xpFill, percent(snapshot.xp, snapshot.xpNeeded));
    setText(this.xpText, "XP " + snapshot.xp + " / " + snapshot.xpNeeded);
    setText(this.wave, String(Math.max(0, snapshot.wave)).padStart(2, "0"));
    setText(this.kills, String(snapshot.kills));
    setText(this.coins, "◆ " + snapshot.coins);
    setText(this.level, "NIVEL " + snapshot.level);
    this.updatePips(snapshot.wave);
    this.updateSlot(0, snapshot);
    this.updateSlot(1, snapshot);
    // Listo se dibuja lleno: es una recarga, no un gasto. En tactil esta bandeja no
    // existe: la Esquiva y el Relevo se leen en sus propios botones.
    if (this.dashFill !== null) {
      setWidthPercent(this.dashFill, readyFraction(snapshot.dashRemaining, snapshot.dashCooldown));
    }
    if (this.swapFill !== null) {
      setWidthPercent(this.swapFill, readyFraction(snapshot.swapRemaining, snapshot.swapCooldown));
    }
    if (this.driftText !== null) {
      const ready = snapshot.dashRemaining <= 0;
      setText(this.driftText, ready ? "Drift listo" : "Drift " + snapshot.dashRemaining.toFixed(1) + "s");
      this.driftText.classList.toggle("is-ready", ready);
    }
    if (this.swapText !== null) {
      const ready = snapshot.swapRemaining <= 0;
      setText(this.swapText, ready ? "Relevo listo" : "Relevo " + snapshot.swapRemaining.toFixed(1) + "s");
      this.swapText.classList.toggle("is-ready", ready);
    }
    this.updateBuffs(snapshot);
    // El perfil de la Horda se anuncia mientras dura: explica por que llegan todos iguales.
    this.horde.hidden = snapshot.horde === null;
    if (snapshot.horde !== null) setText(this.horde, "Horda · " + snapshot.horde);
    setWidthPercent(this.hordeFill, snapshot.horde === null ? 0 : 100);
    // La Racha se lee siempre, con la ventana que le queda; el color avisa si multiplica.
    const hot = snapshot.comboMultiplier > 1;
    setText(this.combo, "Racha ×" + snapshot.comboMultiplier.toFixed(1));
    this.combo.classList.toggle("is-hot", hot);
    if (this.comboFill !== null) {
      setWidthPercent(this.comboFill, hot ? percent(snapshot.comboRemaining, COMBO.window) : 0);
    }
  }

  /** Suelta el nodo cuando la ventana cruza el ancho de quiebre y el armado ya no aplica. */
  destroy(): void {
    this.root.remove();
  }

  setAudio(muted: boolean): void {
    setText(this.audio, muted ? "M sonido off" : "M sonido on");
    this.audio.setAttribute("aria-pressed", muted ? "true" : "false");
    this.audio.classList.toggle("is-muted", muted);
  }

  /** Pips de la Oleada: se encienden las cumplidas, como en el original. */
  private updatePips(wave: number): void {
    const lit = Math.max(0, Math.min(PIP_COUNT, wave));
    for (let index = 0; index < this.pips.length; index += 1) {
      this.pips[index].classList.toggle("is-on", index < lit);
    }
  }

  /**
   * Fichas de Mejora con su barra restante. Una Mejora que se apaga sin aviso se lee
   * como que el arma fallo, asi que el aviso es parte del sistema.
   */
  private updateBuffs(snapshot: RunSnapshot): void {
    const active = snapshot.buffs;
    let shown = 0;
    for (let index = 0; index < this.buffRows.length; index += 1) {
      const row = this.buffRows[index];
      const buff = active[index];
      row.root.hidden = buff === undefined;
      if (buff === undefined) continue;
      shown += 1;
      // Una Mejora Permanente muestra rango acumulado; un Overdrive, el reloj que se agota.
      const permanent = buff.maxRank !== undefined && buff.maxRank > 0;
      const ratio = buff.duration > 0 ? buff.remaining / buff.duration : 0;
      setText(row.name, permanent ? buff.name + " x" + buff.remaining : buff.name);
      setWidthPercent(row.fill, Math.min(100, Math.max(0, ratio * 100)));
      row.root.classList.toggle("is-expiring", !permanent && ratio <= BUFF_EXPIRING_RATIO);
    }
    setText(this.buildTitle, "MEJORAS · " + shown);
  }

  private updateSlot(index: 0 | 1, snapshot: RunSnapshot): void {
    const weapon = snapshot.weapons[index];
    const remaining = Math.max(0, weapon.cooldown);
    const peak = Math.max(
      COOLDOWN_PEAK_MIN,
      this.cooldownPeaks[index] * COOLDOWN_PEAK_DECAY,
      remaining,
    );
    this.cooldownPeaks[index] = peak;
    const empty = weapon.name === "";
    const active = snapshot.activeWeapon === index;
    setText(this.slotNames[index], empty ? "Ranura libre" : weapon.name);
    setText(this.slotStates[index], active ? "ACTIVA" : "RESERVA");
    setWidthPercent(this.slotCooldowns[index], remaining === 0 ? 0 : (remaining / peak) * 100);
    const slot = this.slots[index];
    slot.classList.toggle("active", active);
    slot.classList.toggle("empty", empty);
    this.setSlotArt(index, empty ? null : (WEAPON_BY_NAME.get(weapon.name) ?? null));
  }

  /**
   * Pinta el icono del Arma equipada en la ranura. El data URL se compone una sola vez por
   * Arma: `weaponArtUrl` lo guarda y aca solo se reapunta el `src` cuando cambia.
   */
  private setSlotArt(index: number, id: WeaponId | null): void {
    const art = this.slotArts[index];
    const url = id === null ? null : weaponArtUrl(id);
    const slot = this.slots[index];

    slot.classList.toggle("has-art", url !== null);
    if (url === null) {
      if (!art.hidden) art.hidden = true;
      return;
    }
    if (art.getAttribute("src") !== url) art.setAttribute("src", url);
    if (art.hidden) art.hidden = false;
  }
}
