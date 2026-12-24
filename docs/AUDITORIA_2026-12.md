# Auditoría y propuesta de hoja de ruta (diciembre de 2026)

> Estado: hoja de ruta **aprobada**. R1 a R5, hechas; el cuaderno está pendiente de probarse en un móvil real. Las secciones 2 a 4 describen la app antes de R1.

## 1. Conclusión

**Qué es MyGym:** una herramienta para usar *durante* el entrenamiento. Consultas la técnica de la máquina, apuntas la serie y ves tu progreso. Encima lleva una capa ligera de videojuego: experiencia, monedas y retos que sirven para personalizar tu gimnasio. No es un juego ni un curso.

La consulta ya existe y es sólida. Lo que faltaba era **apuntar series** (R2), y de ahí salen el seguimiento, los retos y las recompensas. Por eso el registro pasa a ser lo primero, después de unos arreglos rápidos de movimiento.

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

**Hecho en R5 (E3–E7):** de 1.027 a 123 llamadas de dibujo y de 846.000 a 149.000 triángulos por repintado, medido en la misma vista. El exterior de las ventanas se cambió por una textura generada en la app, sin volver a hornear: el reflejo horneado de los espejos conserva el paisaje antiguo. Falta medir los fotogramas por segundo en un móvil real.

**Descartado como prioridad:** biselar cantos, dar más metal y suavizar los cilindros de las máquinas. Lo probé y a esta escala apenas se nota. El contraste (E5) y el contacto con el suelo (E4) aportarán más.

**Se mantiene el planteamiento:** cámara ortográfica, luz horneada y geometría por código. Pasar a perspectiva o a luz en tiempo real empeoraría la lectura de los ángulos o el rendimiento.

## 5. Producto: consulta, registro y recompensa

### 5.1 El uso que manda

De pie, con el móvil en una mano, entre series y quizá sin cobertura:

1. Abro la máquina.
2. Veo lo que hice la última vez y, si dudo, la técnica.
3. Apunto peso y repeticiones en **dos toques** (los valores de la última vez ya están puestos).
4. Empieza el descanso.

Si apuntar es más lento que en las notas del móvil, no se usará, y sin datos el resto no tiene sentido.

### 5.2 Qué ayuda y qué falta

| Ya existe | Falta o hay que cambiar |
|---|---|
| 12 estaciones y 40 modalidades, con sus músculos principales y secundarios: permite el seguimiento por máquina y por grupo muscular | Ejercicios que no están en el gimnasio (sentadilla, peso muerto, curl femoral…). Se deben poder apuntar como **ejercicio propio**, sin técnica en 3D |
| Control de carga adaptado a cada máquina | En barra y discos cuenta **solo los discos**: 60 kg en banca son 80 con la barra. El registro debe mostrar y guardar el total sin ambigüedad |
| Ajustes por estación guardados en el dispositivo | Son los de la animación (máximo 10 repeticiones) y se sobrescriben. El historial necesita **datos propios** |
| Diseño para móvil | La escena ocupa la parte alta y no hay botón para apuntar. Tiene que estar siempre a mano y funcionar **antes de que cargue el 3D** |
| Colores por ranura en salas y máquinas | Son la base de la personalización: cambiar paredes, suelo o tapizados no exige volver a hornear la luz |
| — | **Uso sin conexión** e instalación en el móvil. Hoy no hay nada de esto |

### 5.3 Capa de videojuego

| Elemento | Propuesta |
|---|---|
| **Experiencia** | Por sesión registrada, con un tope diario. Sube el nivel y nunca se gasta |
| **Monedas** | Por retos semanales y mensuales. Se gastan en personalizar |
| **Retos** | «Entrena 3 días esta semana», «trabaja la espalda dos veces», «completa todas las zonas este mes», «repasa la técnica de una máquina nueva» |
| **Mi gimnasio** | Primero, colores y acabados de paredes, suelo, estructura, tapizados y discos. Después, piezas de decoración. Al final, modelos distintos de máquina, que son lo más caro de producir |

Reglas para que siga siendo una herramienta:

- **No se premia levantar más peso.** Los récords se celebran, pero no dan monedas: pagar por kilos empujaría a sacrificar la técnica o a inventar datos.
- **La racha es semanal**, no diaria: descansar también es entrenar.
- **Nada útil se bloquea.** Técnica, registro y gráficas están abiertos desde el primer día.
- **Sin dinero real** ni clasificaciones. Los datos los apunta cada uno y no se pueden comprobar.
- **Los discos conservan colores distinguibles** en cualquier acabado, porque indican el peso.
- **La capa se puede ocultar** para quien solo quiera el cuaderno.

### 5.4 Qué pasa con el plan del juego

La rama `claude/pensive-galileo-jod54v` (`docs/JUEGO.md` y su modelo de progreso) no se fusiona tal cual.

- **Se aprovecha:** niveles, resumen semanal, dominio por músculo, y guardado, validación y exportación de datos.
- **Se cambia:** la experiencia sale de entrenar, no de puntuar en retos; la racha pasa a semanal.
- **Se descarta:** el bloqueo de zonas y «Ejecuta tú».
- **Queda como extra:** «Caza el error», un reto corto y opcional.

## 6. Hoja de ruta

Sustituye a la numeración anterior de `PLAN.md`, `CONSEJO_GIMNASIO_3D.md` y `JUEGO.md`.

| Fase | Contenido | Terminada cuando | Tamaño |
|---|---|---|---|
| ✅ **R1 · Arreglos rápidos** | Movimiento A1–A4, encuadre E1, nitidez E2 | Un test limita los saltos de aceleración en las 40 modalidades; la sala entra completa en los cuatro giros | Pequeño |
| ✅ **R2 · Cuaderno** | Apuntar series, última vez, descanso, ejercicios propios, corregir y borrar, exportar e importar, uso sin conexión | Se registra un entrenamiento completo en el móvil y en modo avión; repetir una serie cuesta dos toques | Grande |
| ✅ **R3 · Progreso** | Historial, evolución por máquina, series semanales por grupo muscular sobre el mapa corporal, récords | Cada gráfica cuadra con las series apuntadas | Medio |
| ✅ **R4 · Retos y recompensas** | Experiencia, nivel, monedas, retos semanales y mensuales | Se cumplen las reglas de 5.3, con tests | Medio |
| ✅ **R5 · Mi gimnasio** | Rendimiento E3, escenario E4–E7 y tienda de acabados | Se cumple el objetivo de E3; los acabados se ven bien en los tres temas | Grande |
| **R6 · Pulido** | Avatar vivo A5–A7, «Caza el error», decoración y modelos de máquina, copia en la nube si hace falta | Según lo que se use de verdad | Abierto |

**Por qué el escenario baja a R5:** es donde la personalización le da sentido. Las mejoras de contraste (E5) y los acabados tocan los mismos colores, así que conviene hacerlos juntos.

**Validación del contenido, en paralelo.** La mejor forma de hacerla es usar la app en tu gimnasio desde R2 y marcar cada estación al probarla. Mientras tanto, la app debe indicar qué estaciones están sin revisar.

**Riesgo principal: perder el historial.** Los datos vivirán solo en el dispositivo, y el navegador puede borrarlos (Safari lo hace tras un tiempo sin visitar la web). Por eso la exportación y la instalación entran en R2. Una cuenta con copia en la nube es otra decisión: exige servidor y tratar datos personales.

## 7. Decisiones pendientes

1. **¿Debe la carga cambiar el ritmo del movimiento (A7)?** El plan original dice que la carga no altera la técnica ideal.

**Decidido:** de momento la app es para uso propio, con los datos en el dispositivo. Abrirla a más gente se valorará según resulte.
