import "./ui.css";
import "./hud-art.css";
import "./modals.css";
import { EVOLUTIONS } from "../core/Constants";
import type { PowerUpId, WeaponId } from "../core/Constants";
import type { PowerUpOffer } from "../systems/LevelUp";
import { weaponArtUrl } from "../world/WeaponArt";
import { glyph as powerupGlyph } from "./powerupGlyph";
import { el, mount, ownKeys, refreshScreen, registerScreenLayer, setText, stack, withId } from "./dom";

/** Opciones que ofrece el level-up: 3 de 9, como el original. */
const CHOICES = 3;

/** Prioridad de la capa: el level-up tapa todo lo demas. */
const LAYER_PRIORITY = 50;

/** `Game.buildOffer` reemplaza la ultima carta por una Evolucion con este prefijo. */
const EVOLUTION_PREFIX = "evo:";

const EVOLUTION_BY_ID = new Map(EVOLUTIONS.map((evolution) => [evolution.id, evolution]));

/** Una carta de Evolucion: la Mejora unica que reemplaza a la tercera. */
function isEvolution(id: PowerUpId): boolean {
  return String(id).startsWith(EVOLUTION_PREFIX);
}

/**
 * Arma que la carta ofrece, o null si es una Mejora Permanente. Las cartas de Evolucion
 * muestran el prop del Arma que evolucionan; las permanentes, no: no hay Arma detras.
 */
function evolutionWeapon(id: PowerUpId): WeaponId | null {
  if (!isEvolution(id)) return null;
  return EVOLUTION_BY_ID.get(String(id).slice(EVOLUTION_PREFIX.length))?.weapon ?? null;
}

/** Pildora de rareza: cuantas veces se puede comprar la Mejora que ofrece la carta. */
function rarityText(offer: PowerUpOffer): string {
  if (isEvolution(offer.id)) return "EVOLUCIÓN ÚNICA";
  return "MEJORA · NV " + (offer.rank + 1) + "/" + offer.maxRank;
}

/** Pildora de delta: que se lleva el jugador si la elige. */
function deltaText(offer: PowerUpOffer): string {
  if (isEvolution(offer.id)) return "ÚNICA · ESTA INCURSIÓN";
  return "PERMANENTE · RANGO " + (offer.rank + 1) + "/" + offer.maxRank;
}

/**
 * Panel modal del level-up, con la composicion del original: kicker, «SUBE NIVEL»,
 * hint y tres cartas de 262x294 con paso 22. La escena esta detenida cuando aparece,
 * asi que las teclas 1/2/3 (elegir) y ESC (descartar) se escuchan en window y en
 * captura, para que el Input del juego no las vea.
 */
export class LevelUpOverlay {
  private readonly root: HTMLElement;
  private readonly kicker: HTMLElement;
  private readonly cards: HTMLButtonElement[] = [];
  private readonly rarities: HTMLElement[] = [];
  private readonly names: HTMLElement[] = [];
  private readonly blurbs: HTMLElement[] = [];
  private readonly deltas: HTMLElement[] = [];
  private readonly artSlots: HTMLElement[] = [];
  private readonly arts: HTMLImageElement[] = [];
  private offers: PowerUpOffer[] = [];
  private onPick: ((id: PowerUpId) => void) | null = null;
  private onSkip: (() => void) | null = null;
  private release: (() => void) | null = null;
  private settled = false;

  constructor() {
    const root = withId("div", "levelup", "overlay overlay--levelup");
    root.hidden = true;
    // El dialogo toma el foco el mismo: abrir con una carta resaltada parece una
    // eleccion ya hecha.
    root.tabIndex = -1;

    const kicker = el("p", "levelup-kicker");

    const title = withId("h2", "levelup-title", "levelup-title");
    title.textContent = "SUBE NIVEL";

    const hint = el("p", "levelup-hint", "ELEGÍ UNA MEJORA · [1] [2] [3]");
    const list = el("div", "levelup-list");

    for (let index = 0; index < CHOICES; index++) {
      const rarity = el("span", "levelup-rarity");
      const name = el("span", "levelup-name");

      // Arte del Arma evolucionada: mismo prop que el Menu y el HUD (ADR 0021).
      const art = el("img", "levelup-art");
      art.alt = "";
      art.hidden = true;
      // El glifo se dibuja en show(): cada oferta trae el suyo.
      const artSlot = stack("levelup-art-slot", art);

      const blurb = el("span", "levelup-blurb");
      const delta = el("span", "levelup-delta");
      const key = el("span", "levelup-key", "[" + (index + 1) + "]");

      const card = withId("button", "levelup-option-" + index, "levelup-card");
      card.type = "button";
      card.append(rarity, name, artSlot, blurb, delta, key);
      card.addEventListener("click", () => this.choose(index));
      list.append(card);

      this.cards.push(card);
      this.rarities.push(rarity);
      this.names.push(name);
      this.blurbs.push(blurb);
      this.deltas.push(delta);
      this.artSlots.push(artSlot);
      this.arts.push(art);
    }

    const footer = el(
      "p",
      "levelup-footer",
      "ESC descarta la mejora · 1 2 3 elige",
    );

    const inner = stack("levelup-inner", kicker, title, hint, list, footer);
    root.append(inner);
    mount(root);
    registerScreenLayer("levelup", "levelup", LAYER_PRIORITY);
    this.root = root;
    this.kicker = kicker;
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  show(
    level: number,
    offers: PowerUpOffer[],
    onPick: (id: PowerUpId) => void,
    onSkip: () => void,
  ): void {
    this.offers = offers;
    this.onPick = onPick;
    this.onSkip = onSkip;
    this.settled = false;
    setText(this.kicker, "NIVEL " + level + " ALCANZADO");
    for (let index = 0; index < CHOICES; index++) {
      const offer: PowerUpOffer | undefined = offers[index];
      const card = this.cards[index];
      if (offer === undefined) {
        card.hidden = true;
        continue;
      }
      card.hidden = false;
      card.dataset["powerup"] = offer.id;
      card.dataset["kind"] = isEvolution(offer.id) ? "evolution" : "permanent";
      setText(this.rarities[index], rarityText(offer));
      setText(this.names[index], offer.name);
      setText(this.blurbs[index], offer.blurb);
      setText(this.deltas[index], deltaText(offer));
      this.setCardGlyph(index, offer.id);
      this.setCardArt(index, evolutionWeapon(offer.id));
    }
    this.root.hidden = false;
    refreshScreen();
    this.root.focus({ preventScroll: true });
    this.release?.();
    this.release = ownKeys((event) => this.handleKey(event));
  }

  hide(): void {
    this.root.hidden = true;
    this.release?.();
    this.release = null;
    this.offers = [];
    this.onPick = null;
    this.onSkip = null;
    refreshScreen();
  }

  /**
   * Glifo de la Mejora, con los trazados del original (powerupGlyph). La Evolucion trae
   * el suyo igual, pero su carta muestra el prop y el glifo queda oculto por CSS.
   */
  private setCardGlyph(index: number, id: PowerUpId): void {
    const slot = this.artSlots[index];
    const svg = powerupGlyph(String(id));
    const art = this.arts[index];
    // replaceChildren reengancha el mismo <img>: el arte no se recrea en cada nivel.
    slot.replaceChildren(art, svg);
  }

  /**
   * Prop del Arma en la carta, o la carta con su glifo si no hay captura. Sin renderer el
   * data URL es null y la carta se queda con el nombre, el glifo y la descripcion.
   */
  private setCardArt(index: number, weapon: WeaponId | null): void {
    const art = this.arts[index];
    const card = this.cards[index];
    const url = weapon === null ? null : weaponArtUrl(weapon);
    card.classList.toggle("has-art", url !== null);
    if (url === null) {
      if (!art.hidden) art.hidden = true;
      return;
    }
    if (art.getAttribute("src") !== url) art.setAttribute("src", url);
    if (art.hidden) art.hidden = false;
  }

  private handleKey(event: KeyboardEvent): boolean {
    // ESC descarta la mejora y el Run sigue: es el camino que ya tenia el original.
    if (event.key === "Escape") {
      this.skip();
      return true;
    }
    const index = ["1", "2", "3"].indexOf(event.key);
    if (index < 0) return false;
    this.choose(index);
    return true;
  }

  private choose(index: number): void {
    if (this.settled) return;
    const offer: PowerUpOffer | undefined = this.offers[index];
    const onPick = this.onPick;
    if (offer === undefined || onPick === null) return;
    this.settled = true;
    this.offers = [];
    this.onPick = null;
    this.hide();
    onPick(offer.id);
  }

  private skip(): void {
    if (this.settled) return;
    const onSkip = this.onSkip;
    if (onSkip === null) return;
    this.settled = true;
    this.offers = [];
    this.onSkip = null;
    this.hide();
    onSkip();
  }
}
