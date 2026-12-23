# Auditoría y propuesta de hoja de ruta (diciembre de 2026)

> Estado: **propuesta**. No cambia código de la app. Los arreglos marcados «probado» se han ensayado en una copia aparte.

## 1. Conclusión

La base es sólida, pero la hoja de ruta ha seguido añadiendo funciones sin cerrar la validación del contenido, y el juego educativo ya empezado depende de ella. Orden recomendado:

1. **Arreglar el movimiento** (R1): cambios pequeños que mejoran las 12 estaciones a la vez.
2. **Aligerar el gimnasio** (R2) antes de añadirle más decoración.
3. **Validar Jalón y Prensa**, y lanzar con ellas el primer reto del juego (R3).
4. **Dar vida al avatar y mejorar el escenario** (R4 y R5).

## 2. Estado comprobado

| Comprobación | Resultado |
|---|---|
| Lint, tipos y build | Correctos |
| Tests unitarios | 210 de 210 |
| E2E, escritorio y móvil | 34 superados, 8 omitidos por diseño, 0 fallos |
| `npm audit` | 0 avisos en dependencias de producción; 27 en las de desarrollo (2 críticos, 11 altos), sobre todo por `@remotion/cli` |
| Validación del contenido | **0 de 27 casillas** marcadas en `VALIDACION.md`; las 12 estaciones siguen «pendientes de tu validación» |
| Descarga | La sala pesa 3,2 MB (1,6 MB con gzip), más que todo el resto de la app junta con gzip |

**Sin comprobar:** los fotogramas por segundo en un móvil o un portátil reales. Aquí el WebGL es por software.

## 3. Animaciones

Medido en las 40 modalidades, a 120 muestras por segundo, con el perfil por defecto.

| # | Hallazgo | Dónde | Mejora |
|---|---|---|---|
| A1 | **Tirón a mitad de cada repetición.** La curva cúbica pasa de acelerar al máximo a frenar al máximo en un instante, y su velocidad punta es 3 veces la media. | `src/remotion/timing.ts:49` | Curva de mínima sacudida, `u³(10 − 15u + 6u²)`: punta de 1,9 veces la media |
| A2 | **Quiebros en escápula y tronco.** Las claves se unen con rectas. Se nota sobre todo en jalón y dominadas. | `sampleKeys`, `src/engine/math.ts:106` | Interpolación cúbica monótona (PCHIP), que no se pasa de los ángulos definidos |
| A3 | **Los músculos cambian de golpe** al cambiar de fase (por ejemplo, de 0,45 a 1), tanto en brillo como en volumen. | `activationFor`, `src/remotion/timing.ts` | Transición de 150–250 ms |
| A4 | **Los 12 avatares del gimnasio van sincronizados**, con el mismo ciclo de 4 s. | `ActiveStation`, `src/remotion/HubComposition.tsx` | Desfase por estación y duraciones que encajen en el bucle; coste casi nulo |
| A5 | **Dos segundos de estatua** al empezar: en la preparación nada se mueve. | `buildTimeline`, `src/engine/timeline.ts` | Animar la colocación: manos al agarre, escápulas, inspiración |
| A6 | **No hay respiración ni mirada**, y todo se mueve con un único progreso `p`. | `solve` de cada estación | Capa de vida común sobre la postura: respiración ligada a la fase y micromovimiento de cabeza |
| A7 | **La carga no se nota en el movimiento.** 5 kg y 100 kg se mueven igual. | `timing.ts` | Opcional: concéntrica más lenta y con punto crítico al acercarse al máximo. Es una decisión de contenido |

**A1 y A2 probados juntos:**

| Modalidad | Velocidad punta (m/s) | Salto de aceleración entre muestras (m/s²) |
|---|---|---|
| Jalón prono ancho | 2,14 → 1,36 | 32,6 → 7,5 |
| Dominadas prona ancha | 1,71 → 1,09 | 15,5 → 1,9 |
| Peck-deck, aperturas | 3,16 → 2,01 | 13,3 → 0,5 |
| Press de banca medio | 1,30 → 0,83 | 5,2 → 0,9 |

Pasan 209 de los 210 tests, incluidos todos los de contrato de las estaciones. El que falla («interpolación por claves») exige que la interpolación sea lineal y habría que actualizarlo. No se han pasado los e2e sobre esta prueba.

**A6 tiene una condición:** la capa de vida no debe alterar los ángulos evaluados. Se aplica después de medir, y manos y pies siguen fijos en sus apoyos.

## 4. Escenario isométrico 3D

| # | Hallazgo | Dónde | Mejora |
|---|---|---|---|
| E1 | **La esquina superior de la sala sale cortada** en la vista de arranque. El encuadre supone 1,2 m de alto y las paredes miden 3,2 m. | `src/scene/hubCamera.ts:37` | Incluir la altura de las paredes visibles. La sala se verá algo más pequeña |
| E2 | **La estación se ve más borrosa que el gimnasio.** Se pinta siempre a 1×; el plano llega a 2×. En pantallas de alta densidad se pierde nitidez justo al abrir la máquina. | `src/remotion/StationComposition.tsx` (`dpr={1}`) | La misma densidad adaptativa que el plano. Probado: bordes y barras más nítidos |
| E3 | **1.076 llamadas de dibujo y 859.000 triángulos por repintado** del gimnasio, frente a unas 250 y 137.000 en una estación. | `src/scene/kit.tsx`, `HubComposition.tsx` | Fundir las piezas fijas de cada máquina por material y usar un avatar simplificado de lejos. Objetivo: menos de 250 llamadas y 250.000 triángulos |
| E4 | **Los avatares del gimnasio no dan sombra** y parecen flotar. | `castShadow={false}` en `HubComposition.tsx` | Mancha de contacto bajo cada avatar y máquina, mejor que activar 12 sombras completas |
| E5 | **Las máquinas se confunden con su base**: estructura y plataforma tienen casi el mismo gris azulado. | `src/scene/palette.ts` | Base de caucho más oscura y mate, estructura más clara y un acento por zona |
| E6 | **Rótulos ambiguos.** «Mancuernas» queda junto al press inclinado, «Press inclinado» junto al remo, y «Recepción» no se lee sobre el mostrador oscuro. | `HubComposition.tsx` | Línea guía hasta la máquina, anclaje más bajo y fondo en los nombres de zona |
| E7 | **El exterior de las ventanas parece una sierra**: la silueta de edificios no se reconoce. | `scripts/environment/build_rooms.py` | Paisaje más simple y desenfocado. Requiere volver a hornear (unos 12 min) |

**Descartado como prioridad:** biselar cantos, dar más metal y suavizar los cilindros de las máquinas. Lo probé y a esta escala apenas se nota. El contraste (E5) y el contacto con el suelo (E4) aportarán más.

**Se mantiene el planteamiento:** cámara ortográfica, luz horneada y geometría por código. Pasar a perspectiva o a luz en tiempo real empeoraría la lectura de los ángulos o el rendimiento.

## 5. Cambios en la hoja de ruta

- **Una sola numeración.** «F4» y «F5» significan cosas distintas en `PLAN.md` y en `CONSEJO_GIMNASIO_3D.md`, y el juego usa G0–G6. Propongo R1–R6 para lo que sigue.
- **Cerrar la validación por estaciones**, no las 12 a la vez. Una estación validada puede tener retos; las demás quedan en modo consulta.
- **Integrar el juego en el plan.** La rama `claude/pensive-galileo-jod54v` tiene el plan (`docs/JUEGO.md`) y el modelo de progreso, con tests, sin fusionar.
- **Adelantar la medición en móvil.** El plan del juego la deja para G4; debería ser requisito de R2.

| Fase | Contenido | Terminada cuando | Tamaño |
|---|---|---|---|
| **R1 · Movimiento y nitidez** | A1–A4, E1, E2 | Un test limita los saltos de aceleración en las 40 modalidades; la sala entra completa en los cuatro giros | Pequeño |
| **R2 · Rendimiento** | E3, medición en un móvil y un portátil reales, actualizar Remotion | Se cumplen los objetivos de E3 y hay cifras reales anotadas | Medio |
| **R3 · Validar y primer reto** | Validación de Jalón y Prensa; «Caza el error» (G1) | Las dos estaciones están marcadas como validadas y el reto se juega entero | Medio |
| **R4 · Avatar vivo** | A5, A6; A7 si se aprueba | Los ángulos evaluados no cambian con la capa de vida | Medio |
| **R5 · Escenario v4** | E4–E7 | Revisión en los tres temas y cuatro giros; la sala no supera 3,5 MB | Medio |
| **R6 · Juego completo** | G2–G5 y validación del resto de estaciones | Según `JUEGO.md` | Grande |

## 6. Decisiones pendientes

1. ¿Se aprueba este orden, con R1 primero?
2. ¿El juego educativo es la dirección del producto? Si no, R3 se queda solo en la validación y R6 desaparece.
3. ¿Debe la carga cambiar el ritmo del movimiento (A7)? El plan original dice que la carga no altera la técnica ideal.
