# Modales con la piel del original 2D

Los cinco modales del port 3D (level-up, game over, tienda, pausa y ajustes) siguen
la composición medida del juego 2D: `participantes/jpyunism/docs/ui-replicacion/inventario-medido.md`,
`src/web-ui/screens/*` y `src/web-ui/tokens.css`. Acá quedan las capturas del antes y
del después y las decisiones que se tomaron donde la referencia no alcanzaba.

## Medidas que se copiaron

| Pieza | Original (1280x720) | Port |
|---|---|---|
| Level-up · kicker | 12 px Orbitron, magenta | 12 px |
| Level-up · «SUBE NIVEL» | 46 px Orbitron 900, plato recortado | 46 px, mismo plato |
| Level-up · hint | 14 px mono | 14 px |
| Level-up · cartas | 262x294, paso 22 | 262x294, gap 22 |
| Level-up · nombre | 21 px | 21 px |
| Level-up · glifo | icono de 68 px centrado | 68 px (PNG del Arma o inicial) |
| Level-up · descripción | 13 px Rajdhani, con wrap | 13 px |
| Level-up · delta | 12 px mono, dorado | 12 px |
| Level-up · tecla | [1] [2] [3] abajo a la derecha | igual |
| Game over · título | 84 px Orbitron 900, magenta | `clamp(34px, 9vw, 84px)` |
| Game over · subtítulo | 13 px mono (12 px en el DOM 2D) | 12 px mono |
| Game over · stats | panel 623x99, cinco celdas 30/10 px | 623 px, valores 30 px, etiquetas 11 px |
| Game over · récord | 16 px Orbitron, dorado | 16 px |
| Game over · acciones | 3 botones en paralelogramo | igual, 44 px de alto |
| Pausa | tarjeta 340, título 32 px, Resume 200x48 | 340 px, 32 px, 48 px |
| Ajustes | panel 400, slider 320x6, toggles, cierre | 400 px de ancho, pista 6 px, blancos 44 px |
| Tienda | tarjeta 520, filas de 44, nombre / nivel / costo | igual |

## Decisiones donde había libertad

- **Piso de 11 px**: la píldora de rareza mide 9 px en el canvas de 1280, que escala con
  la ventana; en el port se usa el piso de 11 px que pide la accesibilidad (E2), igual
  que el resto de las etiquetas chicas.
- **Glifos**: cada Mejora Permanente lleva el suyo, con los mismos trazados que el
  original 2D (`PowerUpSelect.drawGlyph`) portados a `src/ui/powerupGlyph.ts`: viewBox
  0 0 48 48, centro 24,24 y R = 22, color por `currentColor`. Los ocho trazados son
  bolt, orbit, shield, bounce, fan, burst, magnet y generic. `piercing-core` cae en
  `generic` a propósito, igual que en el original; cualquier id desconocido también.
  Las Evoluciones conservan su prop PNG (`.levelup-art`), que es lo que mira
  `test-weapon-art.spec.ts`; el glifo queda en el DOM pero oculto en cuanto hay arte.
- **ESC en el level-up**: el original descarta la mejora y sigue. Se implementó con
  `Game.skipLevelUp()`, que cierra el nivel igual que una elección (`completeLevel`) y
  no compra rango; tiene su caso en `test-parity.spec.ts`.
- **Pausa**: tres salidas (Continuar / Ajustes / Menú). Ajustes no se abre solo: el
  original abría la configuración encima de la pausa y no había forma de solo parar.
- **Ajustes**: el original mide 400x400 con menos controles. El port conserva música,
  idioma y la lista de teclas; para acercarse al cuadrado, los interruptores van en dos
  columnas y la lista de controles queda plegada en un `<details>`. Con la ventana baja
  el panel se aprieta (gap 4, padding 10) para que «Volver» quede a la vista.
- **Game over**: se agregó la celda TIEMPO (`RunSummary.timeSec`, que sale de
  `state.elapsed`) y una línea de BÓVEDA con la chatarra guardada, que el original no
  muestra pero el port ya publicaba.
- **Tienda**: la fila es el propio botón, así el blanco pasa de 44 px. El motivo de la
  deshabilitación («Mejora al máximo» / «Te faltan N ◆») se lee en la fila, además del
  `title`.
- **Corte de la carta**: arriba a la derecha y abajo a la izquierda, como en la captura
  del original; el badge `[1]` queda dentro, en la esquina inferior derecha, sin la
  cajita que dibujaba el chrome viejo.

## Verificación

- `./node_modules/.bin/tsc --noEmit` limpio.
- `npx playwright test test-parity.spec.ts` (28 casos, incluido el de ESC) y
  `test-menu`, `test-core-loop`, `test-lang`, `test-weapon-art`: verdes en aislamiento.
- Medición de los cinco modales en runtime: mínimo de tipografía 11 px y ningún blanco
  interactivo por debajo de 44x44.

## Capturas

- `antes/` 1280x720 con la interfaz previa.
- `despues/` 1280x720 con la composición nueva, más los estados de hover y foco del
  level-up y Ajustes en una ventana de 760x640.
