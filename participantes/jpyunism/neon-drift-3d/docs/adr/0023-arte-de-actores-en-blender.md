# Arte de los Actores: el pipeline de las Armas, un actor por vez

[ADR 0022](./0022-arte-de-armas-en-blender.md) dejó los **Actores** en el pack Kenney con una condición: la segunda fase llegaría "con el pipeline ya probado y su propia decisión". El pipeline quedó probado con las cinco **Armas**, así que este ADR toma la decisión y la toma con la misma disciplina: el **Chaser** primero, solo, y los otros tres cuando alguien los modela.

El arte propio se carga si el manifiesto de `public/models/actores/` lo declara. Sin manifiesto, sin archivo o con un GLB roto, el **Actor** vuelve al pack Kenney: [ADR 0011](./0011-arte-de-actores-glb-cc0.md) sigue vigente para los otros tres y el juego nunca depende de que el arte propio haya cargado.

## Considered Options

- **Los cuatro actores de una.** Descartado: es el trabajo artístico más largo del **Port** y el que más puede empeorar, porque la silueta se juzga a 40 px desde arriba. Un solo modelo revela el contrato —orientación, escala, anclaje, acento— antes de comprometer cuatro.
- **Quedarse con el pack Kenney.** Descartado: el kit es coherente y CC0, pero el **Chaser** es el **Enemigo** más frecuente y el que más se ve; era el único actor con una silueta que no decía nada del juego.
- **Reusar el pipeline de las Armas tal cual.** Descartado: el contrato del **Prop de Arma** no sirve para un **Actor**. El Arma se mide por su cañón, se centra en el origen y se muestra de costado; el **Actor** se mide por su dimensión mayor, apoya la base en el piso y se mira desde arriba.
- **Pipeline propio de actores, con un actor por vez.** Elegido: el mismo comando, el mismo Contrato de material y el mismo manifiesto con hashes, pero normalización, anclaje y vista de revisión distintas.

## Consequences

- El `.blend` de un **Actor** se modela con la nariz en +X —la misma convención que el **Prop de Arma**— y el juego la gira a +Z al cargar. Es un cuarto de vuelta en el cargador (`OWN_YAW`), no una regla oral para quien modele.
- El export gana `--kind actor`: mide por la dimensión mayor, apoya la base en Y=0, no renderiza icono y escribe en `public/models/actores/`. La vista de revisión de un **Actor** es cenital, porque es donde el **Jugador** lo va a ver.
- `actorArtSources` publica de dónde salió el arte de cada **Actor** y el gate lo exige: el **Chaser** propio y los otros tres del pack. Sin eso, el pipeline sería un archivo lindo que nadie carga.
- El acento de facción sigue saliendo de `ENEMY[].accent`: el `.blend` no guarda color, igual que el de un **Arma**.
