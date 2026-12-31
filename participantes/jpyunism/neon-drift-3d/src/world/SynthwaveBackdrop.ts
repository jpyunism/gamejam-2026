import * as THREE from "three";

/**
 * El fondo del menú del juego original, dibujado en un canvas 2D y usado como
 * textura de escena. No es una aproximación: son los mismos números que
 * `participantes/jpyunism/src/scenes/MenuScene.ts` (`drawThemeBackground`, rama
 * synthwave), para que el port 3D se vea como el juego que replica.
 *
 * Cielo en bandas, estrellas, sol con degradado y ranuras, glow de horizonte,
 * grilla en perspectiva y reflejo magenta→cian sobre el piso.
 */

/** Paradas del cielo, tal cual el original. */
const SKY_STOPS: Array<[number, number]> = [
  [0, 0x07020f],
  [0.55, 0x1a0637],
  [0.72, 0x4a0a63],
  [1, 0x4a0a63],
];

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

/** Mezcla dos colores 0xRRGGBB y devuelve CSS. */
function mix(a: number, b: number, t: number): string {
  const r = lerpChannel((a >> 16) & 0xff, (b >> 16) & 0xff, t);
  const g = lerpChannel((a >> 8) & 0xff, (b >> 8) & 0xff, t);
  const bl = lerpChannel(a & 0xff, b & 0xff, t);
  return `rgb(${r}, ${g}, ${bl})`;
}

function css(color: number, alpha = 1): string {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Dibuja el fondo completo en el canvas recibido. `width`/`height` son píxeles
 * CSS del viewport; la escala se deriva igual que en el original (s por ancho,
 * sy por alto) para que las proporciones coincidan a cualquier tamaño.
 */
export function drawSynthwaveBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: { floor?: boolean } = {},
): void {
  const withFloor = options.floor ?? true;
  const s = Math.min(1, width / 1280);
  const sy = height / 720;
  const horizon = Math.round(height * 0.74);

  ctx.clearRect(0, 0, width, height);

  // Cielo: 80 bandas con las paradas del original.
  const skyBands = 80;
  const stopColor = (p: number): string => {
    for (let i = 0; i < SKY_STOPS.length - 1; i++) {
      const [p0, c0] = SKY_STOPS[i];
      const [p1, c1] = SKY_STOPS[i + 1];
      if (p <= p1) return mix(c0, c1, (p - p0) / (p1 - p0));
    }
    return css(SKY_STOPS[SKY_STOPS.length - 1][1]);
  };
  for (let i = 0; i < skyBands; i++) {
    const p = i / (skyBands - 1);
    ctx.fillStyle = stopColor(p);
    ctx.fillRect(0, Math.floor((horizon * i) / skyBands), width, horizon / skyBands + 1);
  }

  // Estrellas: 90 puntos, una de cada cuatro en magenta.
  // Piso: 40 bandas que oscurecen hacia abajo (en 3D la grilla la aporta three.js).
  const floorBands = 40;
  for (let i = 0; i < floorBands; i++) {
    const p = i / (floorBands - 1);
    ctx.fillStyle = mix(0x0a0318, 0x05020c, p);
    ctx.fillRect(
      0,
      horizon + Math.floor(((height - horizon) * i) / floorBands),
      width,
      (height - horizon) / floorBands + 1,
    );
  }

  for (let i = 0; i < 90; i++) {
    const x = (i * 197.3) % width;
    const y = (i * 83.7) % (height * 0.62);
    ctx.fillStyle = css(i % 4 === 0 ? 0xff2bd6 : 0xcfefff, 0.55);
    const size = Math.max(1, 1.6 * s);
    ctx.fillRect(x, y, size, size);
  }

  // Sol: halo magenta, 64 bandas amarillo→naranja→magenta y ranuras oscuras.
  const sunCx = width / 2;
  const sunCy = Math.round(height * 0.68);
  const sunR = Math.round(170 * Math.min(s, Math.max(0.55, sy)));
  for (let i = 10; i >= 1; i--) {
    ctx.fillStyle = css(0xff2bd6, 0.026);
    ctx.beginPath();
    ctx.arc(sunCx, sunCy, sunR * (0.24 + (1.86 * i) / 10), 0, Math.PI * 2);
    ctx.fill();
  }
  const sunBands = 64;
  for (let i = 0; i < sunBands; i++) {
    const p0 = i / sunBands;
    const p1 = (i + 1) / sunBands;
    const color =
      p0 < 0.45
        ? mix(0xffe14d, 0xff7a2b, p0 / 0.45)
        : mix(0xff7a2b, 0xff2bd6, (p0 - 0.45) / 0.55);
    const y0 = sunCy - sunR + p0 * 2 * sunR;
    const y1 = sunCy - sunR + p1 * 2 * sunR + 1;
    const ym = (y0 + y1) / 2 - sunCy;
    const half = Math.sqrt(Math.max(0, sunR * sunR - ym * ym));
    if (half <= 0) continue;
    ctx.fillStyle = color;
    ctx.fillRect(sunCx - half, y0, half * 2, y1 - y0);
  }
  for (let i = 0; i < 9; i++) {
    const slitH = Math.max(1, (3 + i * 1.1) * Math.min(s, sy || 1));
    const y = sunCy + (30 + i * 16) * sy;
    if (y > sunCy + sunR) break;
    const ym = y + slitH / 2 - sunCy;
    if (Math.abs(ym) >= sunR) continue;
    const half = Math.sqrt(sunR * sunR - ym * ym);
    ctx.fillStyle = css(0x150527);
    ctx.fillRect(sunCx - half, y, half * 2, slitH);
  }

  // Glow de horizonte.
  ctx.fillStyle = css(0xff2bd6, 0.75);
  ctx.fillRect(0, height * 0.735, width, Math.max(2, 2 * sy));

  // Grilla en perspectiva: verticales que abren al acercarse y horizontales que se juntan.
  if (!withFloor) return;
  ctx.strokeStyle = css(0x00f0ff, 0.34);
  ctx.lineWidth = 1;
  for (let i = -16; i <= 16; i++) {
    ctx.beginPath();
    ctx.moveTo(width / 2 + i * 34 * s, horizon);
    ctx.lineTo(width / 2 + i * 210 * s, height);
    ctx.stroke();
  }
  for (let i = 0; i < 11; i++) {
    const p = Math.pow(i / 10, 1.9) * 0.97;
    const y = horizon + p * (height - horizon);
    ctx.strokeStyle = css(0x00f0ff, 0.14 + p * 0.4);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Reflejo del piso: magenta→cian desvaneciéndose hacia abajo.
  for (let i = 0; i < 30; i++) {
    const p0 = i / 30;
    const p1 = (i + 1) / 30;
    const color = p0 < 0.5 ? mix(0xff2bd6, 0x00f0ff, p0 / 0.5) : css(0x00f0ff);
    const alpha =
      p0 < 0.5
        ? 0.25 * (1 - p0 / 0.5) + 0.05 * (p0 / 0.5)
        : 0.05 * (1 - (p0 - 0.5) / 0.5);
    ctx.fillStyle =
      color.startsWith("rgb(")
        ? color.replace("rgb(", "rgba(").replace(")", `, ${alpha})`)
        : color;
    ctx.fillRect(
      0,
      horizon + p0 * (height - horizon),
      width,
      p1 * (height - horizon) - p0 * (height - horizon) + 1,
    );
  }
}

/**
 * El fondo como textura de escena. Se regenera al cambiar el tamaño del viewport,
 * así el encuadre del sol y la grilla siguen coincidiendo con el original.
 */
export class SynthwaveBackdrop {
  readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private readonly withFloor: boolean;

  constructor(width: number, height: number, options: { floor?: boolean } = {}) {
    this.withFloor = options.floor ?? true;
    this.canvas = document.createElement("canvas");
    const ctx = this.canvas.getContext("2d");
    if (ctx === null) throw new Error("SynthwaveBackdrop: sin contexto 2D");
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.setSize(width, height);
  }

  setSize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.canvas.width = w;
    this.canvas.height = h;
    drawSynthwaveBackdrop(this.ctx, w, h, { floor: this.withFloor });
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
