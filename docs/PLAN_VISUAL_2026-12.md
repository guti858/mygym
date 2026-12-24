# Auditoría visual y nuevo plan (24 de diciembre de 2026)

Sustituye a la fase R6 de `AUDITORIA_2026-12.md`. Parte de la primera prueba real: las mecánicas valen, pero hay tirones, el gimnasio y el cuerpo quedan artificiales y la interfaz parece hecha por IA.

**Cómo se ha mirado:** build de producción en Chromium (el motor de Brave), a 1440×900, 1100×800 y tamaño de móvil, en claro y oscuro. No se ha revisado en un móvil real ni en el Brave del usuario. El tema terminal no se ha vuelto a revisar.

## 1. Conclusión

1. **El cuerpo es el cambio con más efecto por menos trabajo.** Vestirlo sale de la malla actual, sin modelo nuevo. Pasa a ser la vista normal; los músculos, un botón a la vista.
2. **La interfaz hay que rehacerla, no retocarla.** El problema es la suma de adornos y de datos a la vez, no un color.
3. **La sala y las máquinas se rehacen con Blender**, que ya funciona en este entorno (5.3 con Cycles).
4. **Los tirones tienen una causa de diseño:** la animación va a 30 imágenes por segundo, y el plano repinta 12 avatares sin parar.

## 2. Tirones

| # | Hallazgo | Arreglo |
|---|---|---|
| T1 | La animación está fijada a **30 fps** (`src/remotion/props.ts`). En pantallas de 60 o 120 Hz se percibe a saltos aunque el móvil vaya sobrado | 60 fps al reproducir, bajando a 30 solo si el móvil no llega |
| T2 | El plano repinta sin parar los 12 avatares mientras está abierto | Quieto en reposo; se mueve solo la máquina señalada. Ahorra también batería |
| T3 | Cada fotograma pasa por React entero, con textos y paneles | Mover el 3D fuera de React; los paneles se actualizan unas 10 veces por segundo |
| T4 | Una estación hace entre 189 y 298 llamadas de dibujo; el plano, 123 | Agrupar piezas como se hizo en el plano. Objetivo: menos de 120 |
| T5 | Al abrir, bloqueos de hasta **0,84 s** con la CPU frenada 4 veces: la sala viaja como 3,2 MB de texto que hay que descodificar | Sala en fichero binario y preparada en segundo plano |
| T6 | Se ve primero una sala provisional y luego **cambia de golpe** a la definitiva | Una sola sala; mientras llega, su imagen fija |

T1, T2, T4 y T6 se comprueban en el código o en pantalla. T3 es la menos segura: en el perfil, React pesa menos que el propio motor 3D, así que se hará solo si el medidor lo justifica. El peso de cada una en un móvil concreto no se ha medido: aquí no hay GPU real. La fase V1 incluye un medidor de fps para comprobarlo en el teléfono.

## 3. Cuerpo

![Hoy, monolito y con ropa](img/opciones-cuerpo.jpg)

*Prototipos sobre la malla actual. Izquierda, hoy; centro, monolito; derecha, con ropa.*

| Opción | A favor | En contra |
|---|---|---|
| Piel opaca (ya existe, escondida en *Capas › Músculos activos*) | Hecha | Desnudo sin rasgos: maniquí de escaparate |
| **Monolito** de un solo color | El más limpio; el gesto se lee bien | Frío; brazos y tronco se confunden al cruzarse |
| **Con ropa** (recomendada) | Parece una persona entrenando; separa tronco, brazos y piernas; la ropa puede ser una recompensa | Hay que alisar la tela: en el prototipo se marcan los abdominales a través |
| Modelo externo CC0 (por ejemplo, [Quaternius](https://quaternius.com/packs/universalbasecharacters.html)) | Cara y ropa mejor acabadas | Rehacer esqueleto, contactos y medidas de 40 modalidades, y se pierde la correspondencia con los músculos |

**Propuesta:** dos vistas, **Cuerpo** (con ropa, por defecto) y **Músculos** (la actual), con un interruptor junto al nombre del ejercicio. El monolito queda como un aspecto más. En el plano, siempre con ropa.

**Por qué se ve artificial al moverse**, además de la piel: el pelo es un casco, los ojos están vacíos, no respira, está dos segundos quieto al empezar y todo el cuerpo arranca y para a la vez. Los números y puntos sobre las articulaciones tapan justo lo que hay que mirar: pasan a mostrarse al pedirlos o cuando hay un error.

## 4. Sala y máquinas

![Estado actual de las estaciones](img/estado-estacion.jpg)

| # | Qué chirría | Arreglo |
|---|---|---|
| S1 | Texturas de ruido: el cajón de madera parece mármol con vetas y el suelo tiene manchas de nube | Materiales con patrón reconocible: caucho moteado, contrachapado, chapa, espejo |
| S2 | Máquinas hechas de cajas de canto vivo, sin soldaduras, tornillos, costuras ni desgaste | Modelarlas en Blender: cantos redondeados, tapones, costuras, agarres moleteados, sombra horneada en las uniones |
| S3 | Mismo gris plástico para acero, pintura y goma | Tres acabados distintos: pintura satinada, cromo y goma mate |
| S4 | En oscuro, media sala se pierde en negro. En claro, las ventanas se queman en blanco | Luz con intención: focos sobre las máquinas y relleno en los rincones |
| S5 | Flechas, círculos y logos por el suelo sin función | Fuera. Solo líneas de zona y un logo |
| S6 | Los rótulos tapan el gimnasio en el móvil | Nombre solo de la máquina tocada; el resto, en la lista |
| S7 | En la estación, el fondo compite con el ejercicio | Fondo más tranquilo y menos contraste detrás del cuerpo |

En la auditoría anterior descarté biselar las máquinas porque apenas se notaba a la escala del plano. **Rectifico:** en la estación, que es donde se mira la técnica, sí se nota.

**Límite:** desde aquí no hay acceso a bibliotecas de materiales fotográficos (Poly Haven, ambientCG). Se pueden crear materiales buenos por código en Blender; para usar fotos reales hay que permitir `dl.polyhaven.org` en la red del entorno.

## 5. Interfaz

![Estado actual en móvil](img/estado-movil.jpg)

**Lo que delata a la IA**

- Franja de obra, cuadrícula de fondo y naranja sobre negro: disfraz de «app de gimnasio».
- Lema en dos colores («Cada articulación, en su sitio») y antetítulos en máquina de escribir («Gimnasio isométrico · 12 estaciones»). No ayudan a entrenar.
- Todo metido en cajas con borde, muchas dentro de otras, y etiquetas con filo de color.
- Símbolos de texto como iconos (✔ ✖ ⤒ ⤓ ⌂).
- Sin sistema: 25 tamaños de letra y más de 10 redondeos distintos en la hoja de estilos, y tres tipografías.
- La **Consola** es el botón más llamativo de la cabecera, y es la función que menos se usa entrenando.

**Lo que estorba**

- La estación enseña a la vez agarre, carga, tempo, errores, guion y hasta ocho articulaciones con medidor.
- El cuaderno pide elegir máquina en un desplegable, y sus cuatro pestañas viven dentro de una ventana.
- En ordenador sobra una franja vacía abajo mientras los paneles van apretados.

**Dirección propuesta**

![Maqueta](img/maqueta-interfaz.jpg)

*Maqueta estática con datos de ejemplo. El 3D es el actual, no el rehecho.*

- **El color lo ponen los discos.** Interfaz neutra; el color fuerte se reserva para lo que significa algo: discos, músculos y avisos.
- **Una tipografía** (Archivo), con cifras grandes que se lean con el móvil en el banco.
- **Una pregunta por pantalla.** Primero la pauta clave; ángulos, tempo y articulaciones, en «Más detalle».
- **Tres pestañas fijas:** Gimnasio, Cuaderno y Progreso. Los retos van en Gimnasio, junto a lo que se gana.
- **Apuntar a pantalla completa,** con botones grandes y el dibujo de los discos que hay que cargar.
- **Iconos de una familia** (Phosphor), un solo redondeo, sin cajas dentro de cajas.
- Temas claro y oscuro. El verde terminal pasa a ser un acabado de la tienda, y la consola queda en ajustes y con su atajo.

No se pierde ninguna función: cambia qué se ve primero.

## 6. Capa de videojuego

Hoy es una lista de barras en la cuarta pestaña de una ventana: hay que ir a buscarla y el gimnasio no cambia al entrenar.

| Dinámica | Qué es |
|---|---|
| **Cierre de sesión** | Al terminar, resumen de lo hecho, récords, retos que avanzan y monedas ganadas |
| **Tu personaje** | El avatar del plano eres tú: ropa, pelo y calzado se consiguen con monedas |
| **Gimnasio que crece** | Empieza sobrio y gana mobiliario, luces y murales. Las 12 máquinas están siempre |
| **Vitrina** | Récords y retos mensuales como objetos en la sala |
| **Retos a la vista** | El reto más cercano, en la pantalla de inicio |

Siguen las reglas anteriores: no se premia el peso, racha semanal, nada útil bloqueado, sin dinero real y capa ocultable.

## 7. Plan

| Fase | Contenido | Terminada cuando | Tamaño |
|---|---|---|---|
| **V1 · Fluidez y cuerpo** | T1–T6 y medidor de fps; vistas Cuerpo y Músculos, ropa, pelo y cara; respiración y colocación inicial | En tu móvil va suave a 60 fps, o a 30 estables si no llega; das por bueno el cuerpo en movimiento | Grande |
| **V2 · Interfaz** | Sistema visual nuevo, tres pestañas, estación simplificada, apuntar a pantalla completa | Apuntar una serie repetida cuesta dos toques; no se pierde ninguna función; pasan los tests | Grande |
| **V3 · Sala y máquinas** | S1–S7: primero **una** máquina y su rincón como muestra; con tu visto bueno, las otras once y la sala | La muestra te convence; se mantienen los límites de dibujo | Muy grande |
| **V4 · Juego** | Sección 6 | El gimnasio cambia de forma visible tras una sesión; se cumplen las reglas | Medio |

**Estado de V1 (24 de diciembre):**

- Hecho: cuerpo vestido con medidas comprobadas, vistas Cuerpo y Músculos, respiración acompasada con el esfuerzo, ángulos solo al pedirlos o cuando avisan, T1 (60 fps, o 30 estables si el equipo no llega), T2 (sala en reposo) y medidor de fps (*Capas o Más → Medidor de fluidez*).
- Corregido de paso: al abrir una estación por enlace directo, la animación no arrancaba hasta el primer toque.
- Pendiente: T4 (llamadas de dibujo de la estación), T5 (bloqueos al cargar), T6 (cambio brusco de sala), colocación inicial animada, aspecto monolito y pulir cara y pelo. T3, según lo que diga el medidor.

**Por qué este orden:** los tirones estropean cualquier mejora visual, y vestir el cuerpo es barato. La interfaz va antes que la sala porque decide el encuadre y el tamaño con que se verá el 3D. El juego va al final porque su recompensa es, justamente, el gimnasio y el personaje ya mejorados.

**Riesgo principal:** V3. Modelar por código tiene un techo, y por eso empieza con una sola máquina. Si no convence, la alternativa es comprar o descargar modelos con licencia compatible y adaptarlos.
