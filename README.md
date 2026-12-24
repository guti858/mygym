# MyGym · Guion articular

Gimnasio isométrico en el navegador donde cada máquina es una **estación** con un avatar que ejecuta el ejercicio siguiendo un **guion articular**: fases, ángulos objetivo, rangos seguros por articulación, señales técnicas, músculos implicados y **errores típicos que se pueden demostrar**. Carga, agarre/modalidad, tempo y antropometría son configurables y recalculan la cinemática.

> Contenido educativo basado en literatura y consenso técnico (fuentes en cada estación). No sustituye la valoración de un profesional.

## Estado

| Fase | Estado |
|---|---|
| F0 · Contenido biomecánico de las 12 estaciones | ✅ En [`docs/stations/`](docs/stations), generado desde el código · guía en [`docs/VALIDACION.md`](docs/VALIDACION.md) |
| F1 · Cimientos (Vite + React + TS + Remotion + three.js, CI, Pages) | ✅ |
| F2 · Motor biomecánico (antropometría, IK, goniometría 3D, ventanas, fases, momentos) | ✅ con tests |
| F3 · Rebanada vertical: **Jalón al pecho** y **Prensa de piernas 45°** | ✅ pendiente de tu validación |
| F4a · Empuje: **press de banca**, **press inclinado**, **press militar**, **peck-deck** y **fondos** | ✅ pendiente de tu validación |
| F4b · Tracción y brazos: **dominadas**, **remo en T** y **poleas** | ✅ pendiente de tu validación |
| F4c–d · **Abductores / aductores** y **rack de mancuernas** (7 ejercicios) | ✅ pendiente de tu validación |
| Sala realista generada con **Blender** (luz horneada con Cycles) y cámara en órbita por estación | ✅ ver [`docs/ENTORNO_3D.md`](docs/ENTORNO_3D.md) |
| Interfaz **single-view**: cada vista cabe en la pantalla sin desplazarse (Técnica = guion + errores + articulaciones; vista dentro de la escena) | ✅ acta del consejo en [`docs/UX_CONSEJO.md`](docs/UX_CONSEJO.md) |
| **Modelo anatómico propio** (hombre y mujer), con dos vistas: cuerpo vestido (por defecto) y músculos a la vista; generado por código | ✅ ver [`docs/MODELO_ANATOMICO.md`](docs/MODELO_ANATOMICO.md) |
| Gimnasio v2: **navegación** (zoom, desplazamiento, planta, inclinación, teclado), **elegir y abrir** una máquina (tarjeta y acercamiento real de la cámara) y **escenario** con la marca en las cuatro paredes y el suelo, ventanales con exterior y estores, y espejos con reflejo horneado | ✅ fases F1–F3 del acta [`docs/CONSEJO_GIMNASIO_3D.md`](docs/CONSEJO_GIMNASIO_3D.md) |
| Gimnasio v3: **planta** de 17,5 × 12,5 m con pasillos de 1,45 m, cardio, recepción y estiramientos, **recorrido docente** numerado (1 cardio → 6 zona libre) y guiado, **mini-mapa**, **ambiente** día/tarde/noche, sala de estación con el color de su zona y **reflejo vivo** opcional en los espejos | ✅ fases F4–F5 del acta |
| R1 · Movimiento sin tirones, sala completa en el encuadre y estación nítida | ✅ |
| R2 · **Cuaderno**: apuntar series, última vez, descanso, ejercicios propios, copia de seguridad y uso **sin conexión** | ✅ pendiente de probar en un móvil real |
| R3 · **Progreso**: series semanales por grupo muscular sobre el mapa corporal, evolución por ejercicio y récords | ✅ |
| R4 · **Retos**: experiencia, nivel, monedas, racha semanal y retos de la semana y del mes | ✅ |
| R5 · **Mi gimnasio**: acabados que se compran con monedas, plano 8 veces más ligero, sombras de contacto, contraste y rótulos con guía | ✅ falta medir la fluidez en un móvil real |

Hoja de ruta actual (V1–V4): [`docs/PLAN_VISUAL_2026-12.md`](docs/PLAN_VISUAL_2026-12.md). Fases R1–R5, ya hechas: [`docs/AUDITORIA_2026-12.md`](docs/AUDITORIA_2026-12.md). Plan original: [`docs/PLAN.md`](docs/PLAN.md).

## Ver la app sin instalar nada

Versión publicada en Claude (privada para el propietario; se comparte desde su menú *Compartir*): https://claude.ai/artifact/6zr9EbEEPmuqVm97Gruwm6

Para republicarla tras cambios: `npm run build:artifact` y publicar `dist/artifact.html` con los ficheros de `dist/assets/`.

GitHub Pages (https://guti858.github.io/mygym/): el workflow `pages.yml` compila la app y la publica cada vez que se actualiza la **rama por defecto** del repositorio. Requiere *Settings → Pages → Build and deployment → Source: GitHub Actions*; con *Deploy from a branch* Pages sirve el `index.html` de las fuentes (pide `/src/main.tsx`) y la página sale en blanco.

## Uso

```bash
npm install
npm run dev          # app en http://localhost:5173
npm test             # tests del motor y contrato de cada estación
npm run e2e          # pruebas de extremo a extremo (escritorio y móvil); requiere `npm run build`
npm run studio       # Remotion Studio: una composición por estación y variante
npm run docs         # regenera docs/stations/<estación>.md y la matriz muscular desde el código
npm run anatomy:build    # regenera los modelos anatómicos (hombre y mujer) desde scripts/anatomy/gen
npm run anatomy:measure -- M   # perímetros de la piel frente a medias antropométricas
npm run anatomy:bodymap  # regenera los trazados SVG del mapa muscular desde el modelo anatómico
npm run anatomy:lod  # avatar ligero del plano (repetir si cambia el modelo anatómico)
npm run env:layout   # planta del gimnasio para el script de Blender que genera las salas
```

### Cuaderno e instalación en el móvil

*Apuntar serie* abre el formulario con la máquina que estás viendo y los valores de la última vez; apuntar inicia el descanso. En la barra el peso incluye la barra; en la prensa y las palancas se apuntan solo los discos; en las mancuernas, el peso de cada una. *Cuaderno* muestra el historial: toca una serie para corregirla o borrarla.

*Progreso* resume cada semana (de lunes a domingo): una serie cuenta en cada grupo muscular cuyo motor principal trabaja, y aparte como apoyo si solo ayuda. Debajo, la mejor serie y las repeticiones de cada sesión del ejercicio elegido. El récord es la serie con más peso y, a igual peso, con más repeticiones.

*Retos* muestra el nivel, las monedas y los retos de la semana y del mes. Se premia entrenar, apuntar y repasar la técnica (20 segundos mirando una máquina), nunca el peso ni las repeticiones. Todo se calcula a partir del cuaderno (`src/logbook/rewards.ts`), así que borrar una serie también puede quitar lo que dio. Se puede ocultar.

*Mi gimnasio* (desde *Retos*) es la tienda de acabados: paredes, suelo, estructura, tapizados y discos. Tocar uno lo muestra puesto antes de comprarlo. Los acabados están en `src/gym/finishes.ts` y solo cambian colores; un test comprueba que los discos se distinguen y que las máquinas destacan en los tres temas. Las compras viajan en la copia de seguridad.

Los datos se guardan solo en el dispositivo (`localStorage`, clave `mygym:cuaderno`). *Exportar* descarga una copia en JSON e *Importar* añade lo que falte sin borrar nada.

Para usarla sin conexión, ábrela una vez con red y elige *Añadir a pantalla de inicio*. En iPhone, instálala **antes** de empezar a apuntar: la app instalada y Safari no comparten datos.

### Exportar un vídeo de la técnica

Cada estación es una composición de Remotion, así que la misma serie que ves en la app se puede renderizar a MP4:

```bash
npx remotion render src/remotion/index.ts prensa-medios out/prensa.mp4
npx remotion render src/remotion/index.ts jalon-prono-ancho out/jalon.mp4 --props='{"errorId":"balanceo", ...}'
```

En la app, el comando de consola `exportar` imprime el comando exacto con tus ajustes actuales.

### Consola

Pulsa `:` (o el botón *Consola*). Ejemplos: `ir jalon`, `variante supino-estrecho`, `carga 45`, `error balanceo`, `tempo 3-1-1-1`, `vista lateral`, `girar 45`, `inclinar 15`, `zoom 1.5`, `fase siguiente`, `angulos`, `ajuste`, `momentos`, `cuerpo mujer`, `altura 182`, `movilidad cadera 110`, `tema terminal`, `ayuda`. En el gimnasio: `vista iso2`, `vista planta`, `vista inicio`, `girar 90`, `zoom 2`, `recorrido`, `recorrido siguiente`, `recorrido fin`. En los dos: `ambiente noche`.

### Plano del gimnasio

Un clic en una máquina la elige (tarjeta con sus modalidades y músculos); otro clic, *Abrir estación* o Intro la abren con un acercamiento de la cámara. Barra de vista: cuatro isométricas y planta, giro, inclinación, zoom (también Ctrl/⌘ + rueda y pellizco), vista de arranque, capas y pantalla completa. Con zoom, el arrastre desplaza el plano. Teclado sobre el plano: flechas (máquina vecina), Intro, Esc, + −, Q E (girar) y 0 (arranque). Con zoom aparece un mini-mapa; «▶ Recorrido guiado» (en el índice) visita las zonas en el orden de una sesión.

## Arquitectura

```
src/
  engine/        motor puro (sin React): antropometría, cuerpo (FK + IK de dos huesos), métricas
                 goniométricas 3D, ventanas articulares, línea de tiempo por fases, momentos, carga
  stations/      una carpeta por estación: logic.ts (cinemática de la máquina + errores),
                 content.ts (variantes, guion, ventanas, músculos, fuentes), Machine.tsx (3D) y tests
  scene/         kit de piezas paramétricas, avatar maniquí, transportadores, cámara ortográfica en órbita,
                 rayos X de la máquina; env/: salas generadas con Blender (luz horneada)
  remotion/      composiciones (estación y gimnasio): el fotograma determina fase y pose
  app/, ui/      vistas, paneles, consola, mapa muscular SVG (proyección del modelo anatómico)
  logbook/       cuaderno de series: modelo puro, guardado local y copia de seguridad
  state/         estado global (zustand), URL compartible, comandos
```

- **Animación:** Remotion (`@remotion/player` en la app, `@remotion/three` para el 3D). Todo depende de `useCurrentFrame()`: no hay bucles de animación propios.
- **Coherencia entre estaciones:** cinco mecánicas compartidas (cable, palanca con pivote, carril, peso libre, peso corporal) y el mismo esquema de contenido.
- **Tests de contrato** (por estación): la técnica ideal no genera alertas para perfiles de 150 a 195 cm, fémur largo, brazos cortos/largos y poca movilidad; cada error demostrable dispara las alertas que declara.

## Sala del gimnasio (Blender)

Las salas (la de cada estación y el gimnasio completo) salen de `scripts/environment/build_rooms.py`, que usa Blender como módulo de Python (`bpy`): geometría procedural, texturas de detalle sin costuras y luz horneada con Cycles (luminarias, sol y cielo por los ventanales, con rebotes) y el reflejo de los espejos horneado. La marca («◢◣ MYGYM guion articular») va en relieve con las tipografías de la app (`scripts/environment/fonts/`, licencia OFL). La app tiñe cada material con el tema activo y desvanece las paredes que tapan la máquina. Con GPU en local (p. ej. un Mac con Apple Silicon), `--gpu` hornea con Cycles por Metal. Evaluación del entorno, proceso y regeneración en [`docs/ENTORNO_3D.md`](docs/ENTORNO_3D.md).

## Modelo anatómico

El avatar es un modelo **propio, generado por código** (sin mallas de terceros), de hombre o de mujer según *Tu cuerpo*: vestido (vista *Cuerpo*) o con los músculos a la vista bajo una piel translúcida (vista *Músculos*), sobre un mismo cuerpo con medidas comprobadas. Proceso, bases lógicas, calibración y medidas de rendimiento en [`docs/MODELO_ANATOMICO.md`](docs/MODELO_ANATOMICO.md).

- `scripts/anatomy/gen/` genera cada modelo en unos segundos: esqueleto paramétrico con las proporciones del motor, cuerpo esculpido con secciones medidas en cm, ropa y capa profunda por campos de distancia, 44 músculos por lado como láminas de fibras apiladas por capas, y pesos de *skinning* para el rig del motor. Escribe `src/anatomy/data-m.generated.ts` y `data-f.generated.ts`.
- `src/anatomy/rig.ts` traduce cada postura del motor (marcos de pelvis, columna y cuello, IK de brazos y piernas, pronosupinación, dedos cerrados sobre el maneral) a una matriz por hueso; huesos auxiliares de medio giro conservan el volumen en las articulaciones.
- Cada avatar son dos mallas (todo lo opaco y la piel): el color y la contracción de cada músculo salen de tablas de uniformes, sin materiales por pieza. Solo se descarga el modelo del sexo elegido (~360 KB comprimido) y, mientras llega, se ve el maniquí simplificado.
- El mapa muscular del gimnasio («Filtrar por músculo») es una proyección frontal y dorsal del **mismo modelo**: `scripts/anatomy/bodymap-svg.ts` baja los brazos con el propio *skinning*, rasteriza con prueba de profundidad, traza las fronteras entre regiones (compartidas, sin huecos ni solapes) y genera `src/ui/bodymap.generated.ts`.

## Dependencias con licencia propia

Remotion es gratuito para particulares y empresas de hasta 3 personas; por encima hace falta licencia de empresa ([licencia de Remotion](https://www.remotion.dev/license)).

El generador del modelo anatómico usa [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT) para simplificar mallas; es solo una dependencia de desarrollo y no viaja en la app.
