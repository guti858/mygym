# MyGym · Entrenador — plan del juego educativo (v0)

> Estado: **propuesta**. Decisión de partida: juego **educativo** (no arcade) con un **espacio personal de avance**: «Mi gimnasio».

## 1. Idea

La app deja de ser solo de consulta. La persona **aprende técnica practicándola**: el motor (`evaluateFrame`) ya dice, para cada articulación y fase, si está en su ventana `ok`, `warn` o `bad`. Eso es la corrección del juego. Lo que se añade es:

1. **Retos** por estación que usan ese motor (modos de juego, sección 3).
2. **Mi gimnasio**: un espacio personal que recuerda qué has aprendido, cómo evoluciona tu técnica y qué toca después (sección 4).

Principios: se premia **entender** (por qué falla una articulación), no la velocidad ni el grind; ninguna mecánica empuja a cargar más peso; nada de contenido médico (se mantiene el aviso educativo del README).

## 2. Qué reutiliza

| Ya existe | Uso en el juego |
|---|---|
| `evaluateFrame` + ventanas `ok/warn` | Puntuación de cada intento |
| Errores demostrables por estación (≥3 × 12) | Banco de retos «Caza el error» |
| Perfiles antropométricos de test (150–195 cm, movilidad) | «Clientes» del modo «Ajusta la máquina» |
| Recorrido docente (cardio → zona libre) | Orden de desbloqueo de zonas |
| Mapa muscular SVG | Pantalla de dominio por músculo |
| URL compartible y consola | Depuración y, más tarde, compartir retos |

## 3. Modos de juego

| Modo | Mecánica | Qué aprende | Coste |
|---|---|---|---|
| **Caza el error** | El avatar repite con un fallo oculto; eliges cuál (y en qué fase) | Reconocer errores típicos y qué articulación sufre | Bajo: solo datos existentes |
| **Ajusta la máquina** | Llega un cliente con un perfil; regulas modalidad/carga/ajuste hasta que no haya alertas | Adaptar la técnica a la antropometría | Medio |
| **Ejecuta tú** | Controlas `p` (arrastre/gesto) siguiendo el tempo; puntúa mantenerse en ventana y el ritmo | Interiorizar rangos y tempo | Medio-alto: bucle en tiempo real propio (no Remotion) |
| **Sesión** | Encadena 4–6 estaciones de una zona con un objetivo (p. ej. «día de empuje») | Estructura de una sesión | Bajo, sobre los anteriores |

Resultado de cada intento: **puntuación 0–100 → 0–3 estrellas** y un texto de feedback que cita la articulación y la señal técnica (`cues`) correspondiente.

## 4. Espacio personal: «Mi gimnasio»

Pantalla propia, accesible desde la cabecera, con cuatro bloques:

1. **Trayectoria**: línea de tiempo semanal de intentos y estrellas; racha de días con práctica (sin castigo por romperla: solo se muestra).
2. **Dominio por estación**: estrellas máximas, nº de intentos, errores ya reconocidos y los que fallas más.
3. **Dominio muscular**: el mapa corporal coloreado por lo practicado (principal = 1, secundario = 0,5), para ver qué zonas has trabajado poco.
4. **Siguiente paso**: una recomendación (estación con menos dominio de la zona desbloqueada, o repaso del error más fallado).

**Progresión:** XP por intento (según estrellas, con rendimientos decrecientes por repetir lo mismo el mismo día), nivel de entrenador y **zonas que se abren** en este orden: Empuje → Tracción → Brazos → Pierna → Zona libre, cuando la anterior suma estrellas suficientes. Las zonas bloqueadas siguen **visibles y consultables** (el modo estudio no se bloquea nunca); solo se bloquean los retos.

**Datos:** todo local (`localStorage`, versionado y con migración), sin cuenta ni backend. Botones de exportar/importar JSON y «borrar mis datos». Compartir o rankings, solo más adelante y opcionales.

## 5. Hoja de ruta

| Fase | Entrega | Criterio de hecho |
|---|---|---|
| **G0** | Modelo de progreso (`src/game/progress.ts`): intentos, XP, nivel, racha, dominio, desbloqueos, recomendación, persistencia | Tests verdes; sin UI |
| **G1** | «Caza el error» en Jalón y Prensa + pantalla de resultado | Se puede jugar de principio a fin y el intento queda guardado |
| **G2** | «Mi gimnasio» (trayectoria, dominio, siguiente paso) | Refleja los intentos reales; exportar/importar |
| **G3** | «Ajusta la máquina» con 3 perfiles de cliente | Reutiliza `checkIdeal` como criterio de acierto |
| **G4** | «Ejecuta tú» con bucle en tiempo real y controles táctiles | 60 fps en móvil de gama media |
| **G5** | Resto de estaciones, sesiones, PWA instalable | `npm run e2e` en escritorio y móvil |
| **G6** | Empaquetado nativo (Capacitor), si el bucle resulta divertido | — |

## 6. Riesgos y decisiones abiertas

- **Licencia de Remotion**: gratis hasta 3 personas en la empresa. Si la app se comercializa, licencia de empresa o sacarlo del camino en tiempo de ejecución (G4 ya lo evita en el juego).
- **Rendimiento móvil**: medir en G4 las salas horneadas y el modelo anatómico; reflejo vivo desactivado por defecto.
- **Contenido pendiente de validación** (`docs/VALIDACION.md`): un reto solo debe publicarse sobre una estación ya validada.
- **Tono**: sin comparar cuerpos ni retos de peso máximo; el feedback habla de la técnica, no de la persona.
- **Abierto**: ¿una cuenta para sincronizar entre dispositivos? Por ahora, no.
