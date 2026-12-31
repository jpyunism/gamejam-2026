/**
 * Glifos de las Mejoras del level-up.
 *
 * Son los mismos trazados que dibuja el original 2D (`PowerUpSelect.drawGlyph`) y
 * que ya estan portados a SVG en
 * `participantes/jpyunism/src/web-ui/primitives/glyph.ts`: mismo viewBox 0 0 48 48,
 * mismo centro 24,24 y mismo R = 22. Solo cambia el envoltorio: aca no hay catalogo
 * de Armas, el unico consumidor es la carta del nivel.
 *
 * El color sale de `currentColor`; el unico trazo que no lo sigue es la cruz del
 * Escudo, que en el original va en el casi-blanco de la tinta (--nd-ink).
 */

const NS = "http://www.w3.org/2000/svg";

const CX = 24;
const CY = 24;
/** El R del canvas dentro de la caja de 48: 0,95 * 22 = 20,9, con el trazo adentro. */
const R = 22;

/** lineW = max(2, 0.15 * R) en PowerUpSelect.drawGlyph. */
const STROKE = Math.max(2, 0.15 * R);
/** darken(color, 0.72) del canvas: mismo alpha sobre la carta oscura. */
const FILL = 0.28;

type Vec = readonly [number, number];

interface Part {
  d: string;
  /** Relleno con el color del glifo. */
  fill?: "tone";
  /** "text" es la tinta casi blanca de la cruz del Escudo. */
  stroke?: "tone" | "text";
  strokeWidth?: number;
  strokeOpacity?: number;
}

interface Shape {
  parts: readonly Part[];
}

function pt(x: number, y: number, dy = 0): string {
  return `${(CX + x * R).toFixed(2)} ${(CY + dy + y * R).toFixed(2)}`;
}

function poly(points: readonly Vec[], dy = 0): string {
  return (
    points
      .map(([x, y], index) => `${index === 0 ? "M" : "L"}${pt(x, y, dy)}`)
      .join(" ") + " Z"
  );
}

/** Punto mas a la izquierda del circulo y dos semiarcos relativos. */
function circleAt(cx: number, cy: number, radius: number): string {
  const left = (cx - radius).toFixed(2);
  const top = cy.toFixed(2);
  return `M${left} ${top} a${radius} ${radius} 0 1 0 ${radius * 2} 0 a${radius} ${radius} 0 1 0 ${-radius * 2} 0`;
}

/** Las ocho ramas del original, tal cual (lineas 316-347 de la referencia). */
const SHAPES = new Map<string, Shape>([
  [
    "bolt",
    {
      parts: [
        {
          d: poly([
            [0.25, -0.95],
            [-0.5, 0.08],
            [0.02, 0.08],
            [-0.25, 0.95],
            [0.56, -0.1],
            [0.04, -0.1],
          ]),
          fill: "tone",
          stroke: "tone",
          strokeWidth: STROKE,
        },
      ],
    },
  ],
  [
    "orbit",
    {
      parts: [
        { d: circleAt(CX, CY, 0.62 * R), stroke: "tone", strokeWidth: STROKE },
        { d: circleAt(CX, CY, 0.22 * R), stroke: "tone", strokeWidth: STROKE },
        {
          d: `M${pt(-1, 0)} L${pt(-0.3, 0)} M${pt(0.3, 0)} L${pt(1, 0)} M${pt(0, -1)} L${pt(0, -0.3)} M${pt(0, 0.3)} L${pt(0, 1)}`,
          stroke: "tone",
          strokeWidth: STROKE,
        },
        { d: circleAt(CX, CY, 0.12 * R), fill: "tone" },
      ],
    },
  ],
  [
    "shield",
    {
      parts: [
        {
          d: poly([
            [0, -0.9],
            [0.68, -0.55],
            [0.62, 0.18],
            [0, 0.9],
            [-0.62, 0.18],
            [-0.68, -0.55],
          ]),
          fill: "tone",
          stroke: "tone",
          strokeWidth: STROKE,
        },
        {
          d: `M${pt(-0.3, 0)} L${pt(0.3, 0)} M${pt(0, -0.3)} L${pt(0, 0.3)}`,
          stroke: "text",
          strokeWidth: Math.max(2, STROKE * 0.8),
        },
      ],
    },
  ],
  [
    "bounce",
    {
      parts: [
        {
          d: `M${pt(-0.85, 0.55)} L${pt(-0.1, -0.55)} L${pt(0.4, 0.2)} L${pt(0.9, -0.45)}`,
          stroke: "tone",
          strokeWidth: STROKE,
        },
        { d: circleAt(CX - 0.85 * R, CY + 0.55 * R, 0.18 * R), fill: "tone" },
        { d: circleAt(CX + 0.9 * R, CY - 0.45 * R, 0.18 * R), fill: "tone" },
      ],
    },
  ],
  [
    "fan",
    {
      parts: [
        {
          d: `M${pt(-0.8, 0)} L${pt(0.2, -0.65)} M${pt(-0.8, 0)} L${pt(0.45, 0)} M${pt(-0.8, 0)} L${pt(0.2, 0.65)}`,
          stroke: "tone",
          strokeWidth: STROKE,
        },
        { d: circleAt(CX + 0.3 * R, CY - 0.68 * R, 0.16 * R), fill: "tone" },
        { d: circleAt(CX + 0.55 * R, CY, 0.16 * R), fill: "tone" },
        { d: circleAt(CX + 0.3 * R, CY + 0.68 * R, 0.16 * R), fill: "tone" },
      ],
    },
  ],
  [
    "burst",
    {
      parts: [
        { d: circleAt(CX, CY, 0.25 * R), stroke: "tone", strokeWidth: STROKE },
        {
          d: circleAt(CX, CY, 0.56 * R),
          stroke: "tone",
          strokeWidth: Math.max(1.5, STROKE * 0.8),
          strokeOpacity: 0.85,
        },
        {
          d: circleAt(CX, CY, 0.88 * R),
          stroke: "tone",
          strokeWidth: Math.max(1.5, STROKE * 0.6),
          strokeOpacity: 0.6,
        },
        { d: circleAt(CX, CY, 0.14 * R), fill: "tone" },
      ],
    },
  ],
  [
    "magnet",
    {
      parts: [
        {
          d: `M${pt(-0.62, 0)} A${0.62 * R} ${0.62 * R} 0 0 1 ${pt(0.62, 0)}`,
          stroke: "tone",
          strokeWidth: STROKE,
        },
        {
          d: `M${pt(-0.62, 0)} L${pt(-0.62, 0.55)} M${pt(0.62, 0)} L${pt(0.62, 0.55)}`,
          stroke: "tone",
          strokeWidth: STROKE,
        },
      ],
    },
  ],
  [
    "generic",
    {
      parts: [
        {
          d: `M${pt(-0.95, 0)} L${pt(0.7, 0)} M${pt(0.3, -0.42)} L${pt(0.85, 0)} M${pt(0.3, 0.42)} L${pt(0.85, 0)}`,
          stroke: "tone",
          strokeWidth: STROKE,
        },
        {
          d: `M${pt(-0.1, -0.85)} L${pt(-0.1, 0.85)}`,
          stroke: "tone",
          strokeWidth: STROKE,
          strokeOpacity: 0.9,
        },
      ],
    },
  ],
]);

/**
 * Mapa id -> forma. Los doce ids de RUNBUILD del port caen en una rama propia;
 * «piercing-core» es la excepcion a proposito: en el original tambien dibuja la
 * flecha generica, porque no hay glifo de perforacion.
 */
const BY_ID = new Map<string, string>([
  // RUNBUILD del port.
  ["kinetic-amp", "orbit"],
  ["cadence-servos", "bolt"],
  ["neon-thrusters", "bolt"],
  ["aegis-capacitor", "shield"],
  ["magnet-field", "magnet"],
  ["vector-bounce", "bounce"],
  ["piercing-core", "generic"],
  ["split-prism", "fan"],
  ["chain-detonation", "burst"],
  ["phase-wake", "bounce"],
  ["swap-turbine", "shield"],
  ["elemental-catalyst", "burst"],
  // Alias que el catalogo del original ya tenia: si una Mejora cambia de id, sigue
  // cayendo en el glifo que le corresponde.
  ["speed-boost", "bolt"],
  ["cadence-boost", "bolt"],
  ["damage-boost", "orbit"],
  ["shield-boost", "shield"],
  ["temp-shield", "shield"],
  ["bouncing-shots", "bounce"],
  ["rebound", "bounce"],
  ["triple-shot", "fan"],
  ["explosion-on-kill", "burst"],
  ["magnet", "magnet"],
  ["piercing-shots", "generic"],
]);

const GENERIC = SHAPES.get("generic") as Shape;

function svgNode<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

/** Una carta de Evolucion llega como `evo:<id>`; el prefijo no es parte del glifo. */
function normalize(id: string): string {
  return id.startsWith("evo:") ? id.slice(4) : id;
}

/**
 * Glifo de una Mejora del level-up, como SVG inline. Un id desconocido cae en la
 * flecha generica en vez de romper la carta.
 */
export function glyph(id: string, color = "currentColor"): SVGSVGElement {
  const svg = svgNode("svg", {
    viewBox: `0 0 ${CX * 2} ${CY * 2}`,
    "aria-hidden": "true",
    class: "powerup-glyph",
  });
  // currentColor es el valor heredado: solo se escribe si el llamador pide otro color.
  if (color !== "currentColor") svg.style.color = color;
  svg.dataset["powerupId"] = id;

  const name = BY_ID.get(normalize(id));
  const shape = name === undefined ? GENERIC : SHAPES.get(name) ?? GENERIC;

  for (const part of shape.parts) {
    const path = svgNode("path", { d: part.d });
    if (part.fill === "tone") {
      path.setAttribute("fill", "currentColor");
      path.setAttribute("fill-opacity", String(FILL));
    } else {
      path.setAttribute("fill", "none");
    }
    if (part.stroke !== undefined) {
      path.setAttribute("stroke", part.stroke === "text" ? "var(--nd-ink)" : "currentColor");
      path.setAttribute("stroke-width", String(part.strokeWidth ?? STROKE));
      if (part.strokeOpacity !== undefined) {
        path.setAttribute("stroke-opacity", String(part.strokeOpacity));
      }
      path.setAttribute("stroke-linejoin", "round");
      path.setAttribute("stroke-linecap", "round");
    }
    svg.appendChild(path);
  }
  return svg;
}
