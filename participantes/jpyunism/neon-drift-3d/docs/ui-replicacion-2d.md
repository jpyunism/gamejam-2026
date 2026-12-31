# La interfaz del 2D replicada en el port 3D

El juego original (el 2D desplegado en `neon-drift-jpyunism.vercel.app`) es la referencia: este port 3D toma su
paleta, sus tipografías, la composición de cada pantalla y —literalmente— el código de su fondo synthwave.
No es una aproximación a ojo: cada medida sale del inventario que se levantó del original.

## Cómo verlo

```
cd participantes/jpyunism/neon-drift-3d
npm run dev          # http://localhost:5173
```

Nada cambió en el juego: mismos controles, mismos ids, mismo gate. Lo que cambió es la piel y el fondo.

## De dónde salen las medidas

| Fuente | Qué aporta |
|---|---|
| `participantes/jpyunism/src/scenes/MenuScene.ts` (`drawThemeBackground`) | el fondo synthwave, que se portó número por número |
| `participantes/jpyunism/src/ui/PowerUpSelect.ts` (`drawGlyph`) | los trazados de las mejoras que ahora son SVG |
| `participantes/jpyunism/src/ui/HUD.ts`, `HUDLayout.ts` | la composición de esquinas, bandejas y ranuras |
| `participantes/jpyunism/src/ui/VisualTokens.ts` | la paleta y el chrome medidos |
| `https://neon-drift-jpyunism.vercel.app` | el original jugable: de ahí salieron la geometría y las capturas |

## Qué se hizo, por pieza

| Pieza | Archivo | Qué cambió |
|---|---|---|
| Tipografías | `index.html` | Orbitron (títulos), Rajdhani (interfaz) y Share Tech Mono (etiquetas), las del original |
| Paleta y chrome | `src/ui/ui.css` (bloque «Piel Neon Drift 2D») | tokens repintados (`#07030f`, `#00f0ff`, `#ff2bd6`, `#ffe14d`), paneles de borde 2 px con glow de dos strokes, barras con los degradados reales, botón START cian→violeta |
| Fondo | `src/world/SynthwaveBackdrop.ts` | cielo en 80 bandas, 90 estrellas, sol de 64 bandas con 9 ranuras, halo magenta y piso en 40 bandas: `scene.background` del menú, regenerado al redimensionar |
| Menú | `src/ui/MenuOverlay.ts`, `menu.css`, `weaponGlyph.ts` | título en tres capas con su regla, ficha del arma como carta (glifo, `DPS · CAD`, DAÑO/CADENCIA/ALCANCE con barras), slots de 152x72 y pie de acciones |
| HUD | `src/ui/Hud.ts`, `hud-art.css` | composición del original en escritorio y compacto (ADR 0024): VIDA/ESCUDO, Drift/Relevo, Mejoras, Oleada con pips, Nivel/Chatarra, ranuras y bandejas |
| Level-up | `src/ui/LevelUpOverlay.ts`, `powerupGlyph.ts` | cartas de 262x294 con esquina recortada, ocho glifos de mejora distintos y el badge de tecla dentro de la carta |
| Game over | `src/ui/GameOverOverlay.ts` | «SEÑAL PERDIDA», panel de cinco celdas, récord y las tres acciones en paralelogramo |
| Tienda | `src/ui/ShopOverlay.ts`, `Constants.ts` | filas de 44 px con nivel `n/máx`, costo y el motivo cuando no se puede comprar; los cinco ejes se llaman como en el 2D (DAÑO, VELOCIDAD, ESCUDO, REGENERACIÓN, CADENCIA) |
| Pausa y ajustes | `src/ui/PauseOverlay.ts`, `SettingsOverlay.ts` | pausa con Continuar/Ajustes/Menú (los ajustes ya no se abren solos) y ajustes de 400 px |
| Objetivos | `src/ui/TutorialOverlay.ts` | colgado de la columna izquierda: al centro tapaba el bloque de Oleada |

Todo el CSS nuevo vive en tres archivos por pantalla (`menu.css`, `hud-art.css`, `modals.css`) más el bloque de piel
en `ui.css`. No se agregó ninguna dependencia.

## Las tres decisiones que se apartan del original

1. **El menú sigue siendo la Armería orbital.** En el 2D el menú son cinco cartas planas; acá son cinco
   Pedestales 3D con su demo de arma. Cambiar eso mataría el 3D y rompería `test-menu`, que mide los hotspots.
   Lo que se replica es el chrome: el lockup del título, la ficha como carta, los slots y el pie.
2. **La grilla del piso la dibuja three.js.** El fondo portado incluye la grilla del 2D, pero acá se apaga
   (`{ floor: false }`): una grilla pintada en la textura no respeta la cámara y los Pedestales quedarían
   flotando sobre líneas falsas. El cielo, el sol, las estrellas y el degradado del piso sí son los del 2D.
3. **Piso de 11 px.** Dos etiquetas del original miden 9 px; acá se dibujan a 11, igual que la regla E2 del 2D.

## Lo que falta

- **Idioma a medias.** La interfaz sigue el idioma del navegador, pero solo Menú y Ajustes están traducidos:
  con el navegador en inglés quedan un menú en inglés y un HUD y unos modales en español. `test-lang` fija esa
  regla a propósito, así que cerrarla es traducir el resto, no cambiar el default.
- **Evoluciones sin PNG.** En las cartas de level-up la Evolución muestra su imagen de Blender; las Mejoras
  permanentes usan el glifo SVG. Un id sin glifo propio (`piercing-core`) cae en la forma genérica.
- **La fila de ayudas de teclado** (`KeyHints.ts`) no se tocó y en anchos muy chicos se parte en dos renglones.

## Verificación

| Qué | Cómo |
|---|---|
| Tipografía | ningún texto por debajo de 11 px en 1280x720, 1024x768, 900x600, 721x720, 390x844 |
| Solapes | cero intersecciones entre paneles del HUD, tutorial, ranuras y ayudas en esos tamaños |
| Objetivos | el panel de Objetivos ya no intersecta el bloque de Oleada |
| Level-up | tres glifos distintos y el badge dentro de la carta |
| Tipos | `npx tsc --noEmit` limpio |

| Menú | cero solapes en 390x844, 844x390, 1024x768 y 1280x720, con el JSON de rectángulos medido en runtime |
| Gate | `ND_PORT=5311 npx playwright test`: **93 de 93** |
| Tipos | `npx tsc --noEmit` limpio |

Capturas de esta entrega en `docs/ui-replicacion-2d/capturas/` (las nueve pantallas y los dos tamaños de menú),
el fondo suelto en `docs/mockups/fondo-2d-portado.png` y los cinco modales con su antes/después en `docs/ui-modales/`.
