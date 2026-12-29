# Arte de los Actores

El arte propio de los Actores es del proyecto: no viene de ningún pack de terceros y no
arrastra licencia externa. Los tres Actores que todavía no tienen `.blend` siguen usando el
Kenney Space Kit (CC0), cuya licencia vive intacta en `public/models/kenney/LICENSE.txt`.

| Artefacto | Origen |
|---|---|
| `chaser.glb`, `manifest.json` | `art/blender/chaser.blend` |

## Regenerar

El mismo comando que las Armas:

```sh
npm run art:export -- chaser
```

El script sabe si el nombre es un **Arma** o un **Actor** porque lo busca en `WEAPONS` y en
`ENEMY` de `src/core/Constants.ts`. Un **Actor** se mide por su dimensión mayor, apoya la base
en el piso y no tiene icono: el HUD no muestra naves de Enemigo.

Para revisarlo desde arriba, que es como el juego lo mira:

```sh
npm run art:export -- chaser --preview /tmp/chaser.png
```
