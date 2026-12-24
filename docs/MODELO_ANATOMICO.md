# Modelo anatómico propio

El avatar de las estaciones y del gimnasio es un modelo **generado por código**, sin mallas de terceros: hombre y mujer, con dos vistas del mismo cuerpo: **Cuerpo** (vestido, la vista por defecto) y **Músculos** (a la vista bajo una piel translúcida). Sustituye al modelo derivado de Z-Anatomy/BodyParts3D (CC BY-SA), que se ha retirado del repositorio.

- Generador: [`scripts/anatomy/gen/`](../scripts/anatomy/gen) (`npm run anatomy:build`, unos 20 s por sexo).
- Resultado: `src/anatomy/data-m.generated.ts` y `src/anatomy/data-f.generated.ts` (manifiesto JSON + binario base64). La app solo descarga el del sexo elegido.
- Medidas frente a rangos creíbles: `npm run anatomy:measure -- M|F`.
- Vista previa en reposo o posado por el motor (solo desarrollo): con `npm run dev`, abrir `/scripts/anatomy/preview/index.html?sex=F&skin=1` o `?station=press_militar&p=1&skin=solid&act=deltoides_anterior`.
- El mapa muscular del gimnasio sale del mismo modelo: `npm run anatomy:bodymap`.

## Cómo se construye

| Paso | Fichero | Qué hace |
|---|---|---|
| 1. Esqueleto | `skeleton.ts` | Centros articulares y puntos de inserción en postura «A» (brazos a 35°, caderas algo abiertas, palmas al frente) con **las mismas proporciones que el motor** (`computeSegments`): el rig apenas tiene que estirar el modelo. Dedos y pulgar con su curvatura de reposo. |
| 2. Capa profunda | `body.ts` | Hueso y musculatura profunda como unión suave de primitivas con distancia con signo (SDF): caja costal con arcos posteriores junto a la columna, abdomen, pelvis, escápulas, cuello y segmentos de los miembros. Es lo que se ve entre músculo y músculo. |
| 3. Músculos | `muscles.ts`, `loft.ts` | 44 músculos por lado como **láminas de fibras**: estaciones del origen a la inserción (puntos sobre el núcleo en coordenadas del tronco o cilíndricas de cada segmento) y semigrosor por estación. La superficie media se apoya en la capa de debajo (proyección sobre la isosuperficie a la altura del semigrosor), se alisa y se le da una sección elíptica. Se apilan por capas (p. ej. bíceps sobre braquial, gemelo sobre sóleo, trapecio sobre infraespinoso). Los extremos tendinosos salen como piezas de tendón. |
| 4. Cuerpo | `figure.ts` | La forma exterior **no se deduce de los músculos**: se esculpe con secciones medidas en cm (anchura, fondo y posición por altura en tronco, brazo, muslo y pierna). Es la misma superficie en las dos vistas; músculos, capa profunda y huesos se encajan por dentro (`fitInside`). |
| 5. Ropa y acabados | `figure.ts`, `body.ts` | Camiseta, pantalón corto (hombre) o mallas (mujer) y calcetines: el cuerpo suavizado más una holgura, cortado por la línea exacta de cada borde y con canto de tela. La piel que queda tapada se quita. Zapatillas con suela, guantes, pelo, cejas, ojos y labios. |
| 6. Pesos | `weights.ts` | Por proximidad a formas óseas propias, con suavizado sobre la malla. El tronco cuenta como un único hueso frente a los miembros y luego se reparte entre pelvis, lumbar, tórax y cuello por altura (la columna se dobla de forma continua). La ropa y la piel a la vista copian los pesos del cuerpo que cubren: así una capa no atraviesa a otra al doblarse. Antebrazo en 4 bandas de pronosupinación y huesos auxiliares de medio giro en cada articulación. |
| 7. Empaquetado | `pack.ts` | Posiciones cuantizadas a 16 bits, índices de 16 bits por pieza, 4 influencias de 8 bits y un canal auxiliar de 8 bits (abultamiento del vientre muscular / opacidad de la piel). Solo se guarda el lado izquierdo de lo simétrico. |

El rig de ejecución (`src/anatomy/rig.ts`) no cambia: el modelo trae los mismos huesos y puntos que el anterior, y `rig.test.ts` comprueba en las 12 estaciones y en todos los perfiles (hombre y mujer) que las articulaciones del modelo caen sobre las del motor.

## En la app

- **Cuerpo vestido**: una sola malla opaca y una llamada de dibujo. En la sala, los 12 avatares van siempre vestidos y con una versión ligera de 8000 triángulos (`npm run anatomy:lod`, después de regenerar el modelo).
- **Vista de músculos**: una malla opaca (músculos, tendones, capa profunda, huesos, guantes, calzado, pelo y ojos) con un atributo de región; color, brillo, rugosidad y abultamiento de cada región salen de tablas de uniformes (`src/anatomy/materials.ts`). Cambiar qué músculos trabajan es escribir uniformes: sin materiales por pieza ni recompilar.
- **La piel translúcida** de esa vista es otra malla, con el contorno marcado (Fresnel). Se cambia de vista con *Cuerpo / Músculos* en la esquina de la escena o con `mostrar musculos si|no` en la consola.
- **Ángulos**: los números y arcos salen al activar *Capas → Ángulos*; sin esa capa solo aparecen los de las articulaciones que avisan de algo.
- **Contracción**: el vientre de los músculos que trabajan se ensancha hasta 4,5 mm según su nivel y la fase (en el vertex shader, sin coste de CPU).
- **Hombre / mujer**: en *Tu cuerpo* o con `cuerpo mujer`. El sexo también ajusta en el motor la anchura de hombros, cadera y tórax y los perímetros (medias de ANSUR II normalizadas por la talla), así que el ajuste de las máquinas sigue al cuerpo que se ve.

## Proporciones

Medidas del modelo en reposo, tomadas como a una persona (contorno con cinta) y, entre paréntesis, el rango que se le exige. `src/anatomy/model.test.ts` falla si alguna se sale o si la masa por volumen se aparta más del 8 % de la nominal.

| | Hombre (175 cm, 75 kg) | Mujer (163 cm, 60 kg) |
|---|---|---|
| Cuello | 38,6 cm (36–40) | 31,7 cm (30–34) |
| Hombros (anchura) | 48,6 cm (46–51) | 43,2 cm (40–45) |
| Pecho | 97,3 cm (96–104) | 86,7 cm (85–93) |
| Cintura | 80,7 cm (78–86) | 69,7 cm (67–75) |
| Cadera | 97,9 cm (94–101) | 97,9 cm (93–100) |
| Muslo | 56,4 cm (54–60) | 55,5 cm (53–59) |
| Rodilla | 37,9 cm (35–40) | 35,8 cm (33,5–38) |
| Gemelo | 37,8 cm (35,5–39,5) | 35,9 cm (33,5–37,5) |
| Tobillo | 23 cm (21–25) | 21,7 cm (20–24) |
| Brazo | 31,5 cm (29–34) | 27,2 cm (25–29) |
| Antebrazo | 28 cm (26–29,5) | 24 cm (22,5–25,5) |
| Pecho: anchura × fondo | 34,4 × 23,9 cm | 28,4 × 23 cm |
| Cintura: anchura × fondo | 29 × 20,1 cm | 24,8 × 17,6 cm |
| Cadera: anchura × fondo | 35,1 × 22,8 cm | 36,3 × 21,8 cm |

Los rangos son **orientativos**: parten de medias aproximadas de ANSUR II (personal militar de EE. UU., unos 10 kg más pesado), bajadas al peso del modelo. No se han contrastado con las tablas originales.

Contactos que supone el motor (respaldos y almohadillas, `src/stations/common.ts`): hombre: espalda -11.6 (motor -11.7), esternón 12.8 (motor 12.8); mujer: espalda -10.7 (motor -10.9), esternón 11.3 (motor 11.9) (cm).

## Rendimiento

Medición de la primera versión del modelo (solo músculos), antes del cuerpo vestido:

Medido con la build de producción frente a la rama por defecto anterior (Chromium; las llamadas WebGL se cuentan interceptándolas, sin tocar el código):

| | Antes (Z-Anatomy) | Ahora |
|---|---|---|
| Descarga del modelo | 1,60 MB (796 KB gzip), uno solo | 0,80 MB (358 KB gzip) por sexo |
| Importar el módulo / decodificar y montar (Node) | 109 ms / 35 ms | 23 ms / 16 ms |
| Mallas por avatar | ~33 (una por grupo) | 2 |
| Gimnasio (12 avatares): llamadas de dibujo / triángulos por fotograma | 1399 / 2,07 M | 1027 / 0,93 M |
| Estación: llamadas de dibujo / triángulos por fotograma | 243 / 216 k | 195 / 83 k |

## Límites conocidos

- Es un modelo estilizado (maniquí con músculos), no anatómicamente exhaustivo: faltan músculos profundos (romboides, supraespinoso, esplenios…) que quedan en la capa profunda.
- La deformación es *skinning* lineal con huesos auxiliares: la ropa sigue al cuerpo y no hace arrugas ni cuelga.
- El abultamiento por contracción es visual (proporcional al nivel de activación), no una simulación de volumen.
