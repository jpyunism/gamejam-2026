import "./ui.css";
import "./modals.css";
import { META } from "../core/Constants";
import type { UpgradeId } from "../core/Constants";
import { UPGRADE_ORDER } from "../store/MetaProgress";
import type { MetaProgress } from "../store/MetaProgress";
import {
  announceMetaChange,
  el,
  mount,
  ownKeys,
  refreshScreen,
  registerScreenLayer,
  setText,
  stack,
  withId,
} from "./dom";

/** Prioridad de la capa: la tienda tapa el game over del que sale. */
const LAYER_PRIORITY = 40;

/** Texto del efecto al nivel dado, armado desde el step de cada eje. */
function effectText(id: UpgradeId, level: number): string {
  const step = META.upgrades[id].step;
  const total = Math.abs(step * level);
  switch (id) {
    case "damage":
      return "+" + Math.round(total * 100) + "% de dano";
    case "speed":
      return "+" + Math.round(total * 100) + "% de velocidad";
    case "shield":
      return "+" + Math.round(total) + " de escudo maximo";
    case "regen":
      return "-" + Math.round(total * 100) + "% de espera de recarga";
    case "cadence":
      return "-" + Math.round(total * 100) + "% de cooldown";
  }
}

/**
 * Tienda de mejoras permanentes, con la composicion del original: una fila por eje de
 * META.upgrades con el nombre, el nivel n/max y el costo. La fila se apaga cuando no
 * alcanza o la Mejora esta al maximo, y dice el motivo: una fila muerta sin explicacion
 * no es un boton, es un misterio. Se compra con clic o con las teclas 1-5.
 */
export class ShopOverlay {
  private readonly root: HTMLElement;
  private readonly meta: MetaProgress;
  private readonly coins: HTMLElement;
  private readonly buttons = new Map<UpgradeId, HTMLButtonElement>();
  private readonly levels = new Map<UpgradeId, HTMLElement>();
  private readonly costs = new Map<UpgradeId, HTMLElement>();
  private readonly effects = new Map<UpgradeId, HTMLElement>();
  private readonly reasons = new Map<UpgradeId, HTMLElement>();
  private onClose: (() => void) | null = null;
  private release: (() => void) | null = null;

  constructor(meta: MetaProgress) {
    this.meta = meta;
    const root = withId("div", "shop", "overlay overlay--shop");
    root.hidden = true;

    const coins = withId("strong", "shop-coins", "shop-coins-value");
    const wallet = stack(
      "shop-wallet",
      el("span", "shop-wallet-label", "Chatarra"),
      coins,
    );
    const head = stack(
      "shop-head",
      stack(
        "shop-head-copy",
        el("h2", "shop-title", "Tienda"),
        el("p", "shop-kicker", "Mejoras permanentes"),
      ),
      wallet,
    );

    const list = el("div", "shop-list");
    UPGRADE_ORDER.forEach((id) => {
      const upgrade = META.upgrades[id];

      const name = el("span", "shop-name", upgrade.label);
      const effect = el("span", "shop-effect");
      const info = stack("shop-info", name, effect);
      const level = el("span", "shop-level");
      const cost = el("span", "shop-cost");
      const reason = el("span", "shop-reason");

      // La fila ES el boton: el gate la consulta por id, y con la fila entera apuntada
      // el blanco supera los 44 px de alto.
      const button = withId("button", "shop-buy-" + id, "shop-row");
      button.type = "button";
      button.dataset["upgrade"] = id;
      button.append(info, level, cost, reason);
      button.addEventListener("click", () => this.buy(id));
      list.append(button);

      this.buttons.set(id, button);
      this.levels.set(id, level);
      this.costs.set(id, cost);
      this.effects.set(id, effect);
      this.reasons.set(id, reason);
    });

    const close = withId("button", "shop-close", "shop-close");
    close.type = "button";
    close.textContent = "Cerrar";
    close.addEventListener("click", () => this.close());

    const foot = stack(
      "shop-foot",
      close,
      el("p", "overlay-hint", "1-5 compra · ESC cierra"),
    );

    const panel = stack("overlay-panel shop-panel", head, list, foot);
    root.append(panel);
    mount(root);
    registerScreenLayer("shop", "shop", LAYER_PRIORITY);

    this.root = root;
    this.coins = coins;
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  show(onClose: () => void): void {
    this.onClose = onClose;
    this.refresh();
    this.root.hidden = false;
    refreshScreen();
    this.release?.();
    this.release = ownKeys((event) => this.handleKey(event));
  }

  hide(): void {
    this.root.hidden = true;
    this.release?.();
    this.release = null;
    this.onClose = null;
    refreshScreen();
  }

  private close(): void {
    const onClose = this.onClose;
    this.hide();
    onClose?.();
  }

  private buy(id: UpgradeId): void {
    if (!this.meta.buy(id)) return;
    announceMetaChange();
    this.refresh();
  }

  private handleKey(event: KeyboardEvent): boolean {
    if (event.key === "Escape") {
      this.close();
      return true;
    }
    const slot = Number.parseInt(event.key, 10);
    if (!Number.isInteger(slot) || slot < 1 || slot > UPGRADE_ORDER.length) return false;
    const id = UPGRADE_ORDER[slot - 1];
    if (id !== undefined) this.buy(id);
    return true;
  }

  private refresh(): void {
    const coins = this.meta.coins;
    setText(this.coins, "◆ " + coins);
    for (const id of UPGRADE_ORDER) {
      const upgrade = META.upgrades[id];
      const level = this.meta.levelOf(id);
      const cost = this.meta.costOf(id);
      const maxed = cost < 0;
      const short = !maxed && cost > coins;
      const button = this.buttons.get(id);
      const levelNode = this.levels.get(id);
      const costNode = this.costs.get(id);
      const effect = this.effects.get(id);
      const reason = this.reasons.get(id);
      if (levelNode !== undefined) setText(levelNode, "NV " + level + "/" + upgrade.maxLevel);
      if (effect !== undefined) setText(effect, effectText(id, level));
      if (costNode !== undefined) setText(costNode, maxed ? "MÁX" : "◆ " + cost);
      if (reason !== undefined) {
        setText(reason, maxed ? "Mejora al máximo" : short ? "Te faltan " + (cost - coins) + " ◆" : "");
      }
      if (button !== undefined) {
        button.disabled = maxed || short;
        button.setAttribute("aria-disabled", String(button.disabled));
        button.title = maxed
          ? upgrade.label + " · mejora al máximo"
          : short
            ? upgrade.label + " · no te alcanza la chatarra"
            : upgrade.blurb;
      }
    }
  }
}
