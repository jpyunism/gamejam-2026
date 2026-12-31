/**
 * Glifos de las Armas como SVG en linea, para la carta de la Armeria.
 *
 * Son las mismas siluetas que el juego 2D original dibuja en sus tarjetas
 * (participantes/jpyunism/src/web-ui/primitives/glyph.ts): solo cambio el
 * espacio de coordenadas del lienzo, no la forma. El viewBox es 0 0 48 48 con
 * radio 22, asi que la misma extension 0.95 deja 2 px de margen.
 *
 * El color de la silueta sale de currentColor; los acentos que el original fija
 * (mecha de la granada, nucleo de la llama) leen los tokens de la piel.
 */
import type { WeaponId } from "../core/Constants";

type Vec = readonly [number, number];

const NS = "http://www.w3.org/2000/svg";
const CX = 24;
const CY = 24;
/** R del lienzo del original expresada en la caja de 48. */
const R = 22;
/** Ancho de trazo del original: max(1.5, 0.1 * R). */
const STROKE = 2.2;
/** Relleno de cuerpo del original: la silueta se lee, el interior no tapa el fondo. */
const BODY_FILL = 0.22;

interface GlyphPart {
  d: string;
  /** "tone" sigue el color del Arma; "gold" es el acento de la piel; "text" el casi blanco. */
  fill?: "tone" | "gold" | "none";
  fillOpacity?: number;
  stroke?: "tone" | "gold" | "text";
  strokeWidth?: number;
  strokeOpacity?: number;
}

function pt(x: number, y: number, dy = 0): string {
  return (CX + x * R).toFixed(2) + " " + (CY + dy + y * R).toFixed(2);
}

function poly(points: readonly Vec[], dy = 0): string {
  return (
    points.map(([x, y], index) => (index === 0 ? "M" : "L") + pt(x, y, dy)).join(" ") + " Z"
  );
}

/** Punto de arco para la mecha de la granada: centro + r * (cos, sin). */
function arc(cx: number, cy: number, radius: number, start: number, sweep: number): string {
  const x1 = cx + radius * Math.cos(start);
  const y1 = cy + radius * Math.sin(start);
  const x2 = cx + radius * Math.cos(start + sweep);
  const y2 = cy + radius * Math.sin(start + sweep);
  return "M" + x1.toFixed(2) + " " + y1.toFixed(2) + " A" + radius + " " + radius + " 0 0 1 " + x2.toFixed(2) + " " + y2.toFixed(2);
}

function build(): Record<WeaponId, GlyphPart[]> {
  const plasma: GlyphPart[] = [
    {
      d: poly([[0, -0.94], [0.4, 0.07], [0.87, 0.87], [0, 0.53], [-0.87, 0.87], [-0.4, 0.07]]),
      fill: "tone",
      fillOpacity: BODY_FILL,
      stroke: "tone",
      strokeWidth: STROKE,
    },
    {
      d: "M" + pt(-0.2, 0.02) + " a" + 0.2 * R + " " + 0.2 * R + " 0 1 0 " + 0.4 * R + " 0 a" + 0.2 * R + " " + 0.2 * R + " 0 1 0 " + -0.4 * R + " 0",
      fill: "tone",
    },
  ];

  const nadeBodyY = 0.14 * R;
  const nadeR = 0.56 * R;
  const grenade: GlyphPart[] = [
    {
      d: "M" + pt(-0.56, 0.14) + " a" + nadeR + " " + nadeR + " 0 1 0 " + nadeR * 2 + " 0 a" + nadeR + " " + nadeR + " 0 1 0 " + -nadeR * 2 + " 0",
      fill: "tone",
      fillOpacity: BODY_FILL,
      stroke: "tone",
      strokeWidth: STROKE,
    },
    {
      d: "M" + pt(0, 0.14 - 0.56) + " L" + pt(0, -0.86) + " M" + pt(-0.25, -0.86) + " L" + pt(0.25, -0.86),
      stroke: "tone",
      strokeWidth: STROKE,
    },
    { d: arc(CX, CY + nadeBodyY, 0.3 * R, 0.25, 0.55), stroke: "gold", strokeWidth: 1.54 },
    { d: arc(CX, CY + nadeBodyY, 0.3 * R, Math.PI / 2 + 0.25, 0.55), stroke: "gold", strokeWidth: 1.54 },
    { d: arc(CX, CY + nadeBodyY, 0.3 * R, Math.PI + 0.25, 0.55), stroke: "gold", strokeWidth: 1.54 },
    { d: arc(CX, CY + nadeBodyY, 0.3 * R, (3 * Math.PI) / 2 + 0.25, 0.55), stroke: "gold", strokeWidth: 1.54 },
  ];

  const pulse: GlyphPart[] = [
    {
      d:
        "M" + pt(-0.75, 0) + " L" + pt(-0.15, 0) + " M" + pt(0.1, -0.34) + " L" + pt(0.78, -0.34) +
        " M" + pt(0.1, 0) + " L" + pt(0.9, 0) + " M" + pt(0.1, 0.34) + " L" + pt(0.78, 0.34),
      stroke: "tone",
      strokeWidth: 3.52,
    },
    {
      d: poly([[-0.98, 0], [-0.62, -0.3], [-0.62, 0.3]]),
      fill: "tone",
      fillOpacity: BODY_FILL,
      stroke: "tone",
      strokeWidth: 1.76,
    },
  ];

  const electric: GlyphPart[] = [
    {
      d: poly([[0.25, -0.95], [-0.5, 0.08], [0.02, 0.08], [-0.25, 0.95], [0.56, -0.1], [0.04, -0.1]]),
      fill: "tone",
      fillOpacity: BODY_FILL,
      stroke: "tone",
      strokeWidth: STROKE,
    },
  ];

  const flame: GlyphPart[] = [
    {
      d: poly([
        [0, -0.95], [0.28, -0.48], [0.55, -0.14], [0.52, 0.28], [0.3, 0.68],
        [0, 0.9], [-0.3, 0.68], [-0.52, 0.28], [-0.55, -0.14], [-0.28, -0.48],
      ]),
      fill: "tone",
      fillOpacity: BODY_FILL,
      stroke: "tone",
      strokeWidth: STROKE,
    },
    {
      d: poly([[0, -0.15], [0.22, 0.22], [0.2, 0.55], [0, 0.74], [-0.2, 0.55], [-0.22, 0.22]], 0.12),
      fill: "gold",
    },
  ];

  return { plasma, pulse, grenade, electric, flame };
}

const SHAPES = build();

function svgNode<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

/**
 * Glifo de un Arma como SVG en linea. La carta, el HUD y el Level-up pueden
 * compartir el dibujo; el color lo pone el contenedor con currentColor.
 */
export function weaponGlyph(id: WeaponId): SVGSVGElement {
  const svg = svgNode("svg", {
    viewBox: "0 0 " + CX * 2 + " " + CY * 2,
    "aria-hidden": "true",
    class: "menu-glyph",
  });
  svg.dataset["weapon"] = id;

  for (const part of SHAPES[id]) {
    const path = svgNode("path", { d: part.d });
    if (part.fill === "tone") {
      path.setAttribute("fill", "currentColor");
      path.setAttribute("fill-opacity", String(part.fillOpacity ?? 1));
    } else if (part.fill === "gold") {
      path.setAttribute("fill", "var(--nd-gold)");
    } else {
      path.setAttribute("fill", "none");
    }
    if (part.stroke !== undefined) {
      const stroke =
        part.stroke === "gold" ? "var(--nd-gold)" : part.stroke === "text" ? "var(--nd-ink)" : "currentColor";
      path.setAttribute("stroke", stroke);
      path.setAttribute("stroke-width", String(part.strokeWidth ?? STROKE));
      if (part.strokeOpacity !== undefined) path.setAttribute("stroke-opacity", String(part.strokeOpacity));
      path.setAttribute("stroke-linejoin", "round");
      path.setAttribute("stroke-linecap", "round");
    }
    svg.appendChild(path);
  }
  return svg;
}
