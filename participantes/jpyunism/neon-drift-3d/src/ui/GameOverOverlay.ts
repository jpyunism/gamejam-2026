import "./ui.css";
import "./modals.css";
import type { MetaProgress } from "../store/MetaProgress";
import {
  META_CHANGED_EVENT,
  el,
  mount,
  ownKeys,
  refreshScreen,
  registerScreenLayer,
  setText,
  stack,
  withId,
} from "./dom";

/** Resumen que el Run deja al terminar. */
export interface RunSummary {
  wave: number;
  level: number;
  kills: number;
  /** Segundos jugados: la primera celda del original. */
  timeSec: number;
  runCoins: number;
  totalCoins: number;
}

/** Lo que se puede hacer desde el game over. */
export interface GameOverActions {
  restart(): void;
  menu(): void;
  shop(): void;
}

/** Prioridad de la capa: tapa la pausa y el menu, queda debajo de la tienda. */
const LAYER_PRIORITY = 30;

/** mm:ss, como el reloj del original. */
function mmss(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = String(Math.floor(safe / 60)).padStart(2, "0");
  const seconds = String(safe % 60).padStart(2, "0");
  return minutes + ":" + seconds;
}

/** Una celda del panel de stats: valor grande arriba, etiqueta mono abajo. */
function cell(
  modifier: string,
  valueId: string,
  label: string,
): [HTMLElement, HTMLElement] {
  const value = withId("strong", valueId, "gameover-value");
  const node = stack(
    "gameover-stat " + modifier,
    el("span", "gameover-label", label),
    value,
  );
  return [node, value];
}

/**
 * Pantalla de fin de Run con la composicion del original: «SEÑAL PERDIDA», subtitulo
 * mono, panel de cinco celdas (tiempo, oleada, nivel, abatidos, chatarra), record y tres
 * salidas. La escritura del record es de Game.endRun: aca solo se lee, o el Game Over se
 * auto-premiaria una marca que todavia no cerro. Las teclas R (reiniciar), S (tienda) y M
 * (menu) se escuchan en captura para que el Input del juego no las repita.
 */
export class GameOverOverlay {
  private readonly root: HTMLElement;
  private readonly meta: MetaProgress;
  private readonly time: HTMLElement;
  private readonly wave: HTMLElement;
  private readonly level: HTMLElement;
  private readonly kills: HTMLElement;
  private readonly coins: HTMLElement;
  private readonly total: HTMLElement;
  private readonly bestWave: HTMLElement;
  private readonly bestTime: HTMLElement;
  private actions: GameOverActions | null = null;
  private release: (() => void) | null = null;

  constructor(meta: MetaProgress) {
    this.meta = meta;
    const root = withId("div", "gameover", "overlay overlay--gameover");
    root.hidden = true;
    root.tabIndex = -1;

    const title = el("h2", "gameover-title", "SEÑAL PERDIDA");
    const subtitle = el(
      "p",
      "gameover-subtitle",
      "FIN DE LA CORRIDA · SECTOR 09",
    );

    // Cinco celdas, en el orden del original.
    const [timeCell, time] = cell("gameover-stat--time", "gameover-time", "Tiempo");
    const [waveCell, wave] = cell("gameover-stat--wave", "gameover-wave", "Oleada");
    const [levelCell, level] = cell("gameover-stat--level", "gameover-level", "Nivel");
    const [killsCell, kills] = cell("gameover-stat--kills", "gameover-kills", "Abatidos");
    const [coinsCell, coins] = cell("gameover-stat--coins", "gameover-coins", "Chatarra");
    const stats = stack("gameover-stats", timeCell, waveCell, levelCell, killsCell, coinsCell);

    const bestWave = withId("strong", "gameover-best-wave");
    const bestTime = withId("strong", "gameover-best-time");
    const record = el("p", "gameover-record");
    record.append("RÉCORD PERSONAL: OLEADA ", bestWave, " · ", bestTime);

    // Lo que queda guardado en la cuenta: el original no lo mezcla con la chatarra del Run.
    const total = withId("strong", "gameover-total");
    const vault = el("p", "gameover-vault");
    vault.append("BÓVEDA ◆ ", total);

    const restart = withId("button", "restart", "nd-button nd-button--primary");
    restart.type = "button";
    restart.textContent = "REINTENTAR [R]";
    restart.addEventListener("click", () => this.actions?.restart());
    const shop = withId("button", "gameover-shop", "nd-button");
    shop.type = "button";
    shop.textContent = "MEJORAS [S]";
    shop.addEventListener("click", () => this.actions?.shop());
    const menu = withId("button", "gameover-menu", "nd-button nd-button--ghost");
    menu.type = "button";
    menu.textContent = "MENÚ [M]";
    menu.addEventListener("click", () => this.actions?.menu());

    const actions = stack("gameover-actions", restart, shop, menu);
    const inner = stack("gameover-inner", title, subtitle, stats, record, vault, actions);
    root.append(inner);
    mount(root);
    registerScreenLayer("gameover", "gameover", LAYER_PRIORITY);

    this.root = root;
    this.time = time;
    this.wave = wave;
    this.level = level;
    this.kills = kills;
    this.coins = coins;
    this.total = total;
    this.bestWave = bestWave;
    this.bestTime = bestTime;
    document.addEventListener(META_CHANGED_EVENT, this.syncTotal);
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  show(summary: RunSummary, actions: GameOverActions): void {
    this.actions = actions;
    setText(this.time, mmss(summary.timeSec));
    setText(this.wave, String(summary.wave).padStart(2, "0"));
    setText(this.level, String(summary.level).padStart(2, "0"));
    setText(this.kills, String(summary.kills));
    setText(this.coins, String(summary.runCoins));
    setText(this.total, String(summary.totalCoins));
    this.syncRecords();
    this.root.hidden = false;
    refreshScreen();
    this.release?.();
    this.release = ownKeys((event) => this.handleKey(event));
  }

  hide(): void {
    this.root.hidden = true;
    this.release?.();
    this.release = null;
    this.actions = null;
    refreshScreen();
  }

  /** La tienda cambia el total mientras la pantalla sigue abierta. */
  private readonly syncTotal = (): void => {
    setText(this.total, String(this.meta.coins));
    this.syncRecords();
  };

  /** Los records son de la cuenta: se leen, nunca se escriben desde aca. */
  private syncRecords(): void {
    setText(this.bestWave, String(this.meta.bestWave).padStart(2, "0"));
    setText(this.bestTime, mmss(this.meta.bestTimeSec));
  }

  private handleKey(event: KeyboardEvent): boolean {
    switch (event.key.toLowerCase()) {
      case "r":
        this.actions?.restart();
        return true;
      case "s":
        this.actions?.shop();
        return true;
      case "m":
        this.actions?.menu();
        return true;
      default:
        return false;
    }
  }
}
