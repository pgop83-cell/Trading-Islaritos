# Estudio nocturno de reglas · 2026-12-30 04:35 (hora de España)

Histórico simulado: velas de 1 hora de 25 valores entre 2024-02-01 y 2026-12-29 (730 sesiones), capital inicial 300 €, deslizamiento 0,05% por lado. Las variantes se eligen con el tramo **hasta 2026-04-09** (entrenamiento) y se comprueban con el tramo **desde 2026-04-09** (validación, lo más reciente, que el buscador no ve). Se han probado **1947** combinaciones de reglas.

## Ajuste automático de hoy (últimos 6 meses)
Se eligen reglas con lo ocurrido entre 2026-06-30 y 2026-10-29 y se comprueban con 2026-10-29 a 2026-12-29, que el buscador no ve. Se han probado 1419 combinaciones con como mucho 3 cambios cada una.

**Hoy no se cambia nada:** ninguna combinación mejora lo bastante en los 2 últimos meses sin empeorar en los 3 años (descartadas por la comprobación: 8, por el histórico largo: 0).

| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · 4 meses para elegir | 57 | +50,04 € | 1,71 | 45,6% | 5,2% | 0,25 |
| Actual · 2 últimos meses | 28 | +11,02 € | 1,28 | 60,7% | 8,3% | 0,26 |

Frenos del ajuste: máximo 3 reglas por noche, mejora mínima de 1.5 € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de 9 € en los 3 años, reglas fijadas a mano que no se tocan (Riesgo por operación %, Máx. caja por posición, minNotional), freno diario siempre puesto y marcha atrás automática si en real se pierde más del 3% desde el último cambio.

## Estudio de casi 3 años (solo informativo)

### Resumen
- **Hay una combinación que mejora en los dos tramos.** En validación pasa de +56,54 € a +111,90 € y la caída máxima de 14.1% a 9.7%.
- Cambios que propone: Puntuación mínima 2 → **1,5** · Seguimiento (× ATR, 0 = sin) 2 → **2,5** · Máx. velas en cartera 14 → **21** · Máx. caja por posición 60% → **25%** · Freno diario % (0 = sin) 1 → **2** · Filtro de tendencia y SPY sí → **no** · Exigir un mínimo de movimiento (ATR % del precio) 0,6 → **0**.
- Por mitades de la validación: +80,24 € → +94,03 € y -23,70 € → +17,86 €.
- Configuración actual (perfil moderado) en todo el histórico: +87,33 € en 616 operaciones, 45.5% de aciertos, caída máxima 33.7%.
- Cambio suelto más claro: Exigir un mínimo de movimiento (ATR % del precio) 0,6 → **0** (validación +56,54 € → +84,60 €).

## Configuración actual frente a la mejor encontrada
| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · entrenamiento | 474 | +30,79 € | 1,05 | 44,5% | 33,7% | 0,04 |
| Actual · validación | 142 | +56,54 € | 1,24 | 48,6% | 14,1% | 0,13 |
| Propuesta · entrenamiento | 781 | +245,80 € | 1,22 | 45,5% | 24,9% | 0,08 |
| Propuesta · validación | 286 | +111,90 € | 1,2 | 43,7% | 9,7% | 0,06 |

Factor beneficio = lo ganado entre lo perdido (más de 1 es ganar). R = resultado medido en lo que se arriesgaba hasta el stop.

### Reglas de la propuesta
| Regla | Actual | Propuesta |
|---|---|---|
| Velas de ruptura | 4 | 4 |
| Puntuación mínima | 2 | **1,5** |
| Stop (× ATR) | 3 | 3 |
| Stop máximo % | 3,5 | 3,5 |
| Objetivo (R) | 4 | 4 |
| Seguimiento (× ATR, 0 = sin) | 2 | **2,5** |
| Máx. velas en cartera | 14 | **21** |
| Riesgo por operación % | 2 | 2 |
| Posiciones a la vez | 3 | 3 |
| Máx. caja por posición | 60% | **25%** |
| Freno diario % (0 = sin) | 1 | **2** |
| Pausa tras stop (h) | 0 | 0 |
| Filtro de tendencia y SPY | sí | **no** |
| No comprar con la ruptura de la primera vela del día | no | no |
| No comprar en la última media hora | no | no |
| Exigir un mínimo de movimiento (ATR % del precio) | 0,6 | **0** |
| Vender todo al cierre (no dormir con acciones) | no | no |

## Cambios de una sola regla que mejoran en los dos tramos
| Cambio | Validación: resultado | Validación: caída máx. | Entrenamiento: resultado |
|---|---|---|---|
| Exigir un mínimo de movimiento (ATR % del precio): 0,6 → 0 | +56,54 € → +84,60 € | 14.1% → 13.9% | +30,79 € → +93,76 € |
| Máx. caja por posición: 60% → 25% | +56,54 € → +103,27 € | 14.1% → 5.9% | +30,79 € → +60,33 € |
| Pausa tras stop (h): 0 → 48 | +56,54 € → +113,11 € | 14.1% → 7.4% | +30,79 € → +37,17 € |
| Seguimiento (× ATR, 0 = sin): 2 → 1,5 | +56,54 € → +66,35 € | 14.1% → 12.8% | +30,79 € → +36,43 € |

**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** Stop (× ATR) → 1 (-225,33 €) · Vender todo al cierre (no dormir con acciones) → sí (-210,20 €) · Máx. velas en cartera → 4 (-183,32 €) · Stop máximo % → 2 (-106,45 €).

## Reglas nuevas probadas (aún no están en el bot)
| Regla | Validación | Entrenamiento | ¿Ayuda? |
|---|---|---|---|
| No comprar con la ruptura de la primera vela del día | -46,73 € | -56,98 € | no |
| No comprar en la última media hora | -6,81 € | -7,34 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0% | +28,06 € | +62,97 € | sí, en los dos tramos |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,3% | +28,06 € | +62,97 € | sí, en los dos tramos |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,5% | +61,61 € | +14,80 € | sí, en los dos tramos |
| Vender todo al cierre (no dormir con acciones) | -71,32 € | -138,88 € | no |

## Por dónde se pierde con la configuración actual (simulación, todo el histórico)
| Motivo de venta | Operaciones | Resultado |
|---|---|---|
| STOP_LOSS | 105 | -545,66 € |
| SEÑAL_BAJISTA | 174 | -246,25 € |
| TAKE_PROFIT | 8 | +136,54 € |
| TRAILING_STOP | 89 | +289,52 € |
| MAX_BARS_HOLD | 240 | +453,18 € |

Ventas por hueco (la acción abrió por debajo del stop): 53, con -116,07 €.

Empresas que más restan: GOOGL -17,47 € (30) · V -17,36 € (5) · BAC -13,47 € (56) · KO -11,73 € (17). Las que más suman: ORCL +47,53 € (64) · AAPL +33,62 € (24) · NVDA +24,95 € (86) · TSLA +24,77 € (27).

## Operaciones reales del bot
- Últimas 36 h: 1 compra(s) y 2 venta(s), resultado -0,65 €.
  - NFLX: +1,04 € · MAX_BARS_HOLD (14 velas) · 123.0 h · Se agotó el tiempo máximo de permanencia · Se mantuvo 5 noche(s)
  - NVDA: -1,69 € · SEÑAL_BAJISTA · 21.0 h · Ruptura bajista con la posición en pérdida: se vendió antes de tocar el stop · Compra en la última hora de sesión (se arrastra la noche) · Se mantuvo 1 noche(s)
  - Compra NVDA a 141.9 € · Ruptura alcista 4v (+0.56% vs máx 141.12) · Umbral 2.00 · Sesgo +0.05
- Compras frenadas por los filtros: FILTRO_TENDENCIA 2 · SIN_SALDO 3 · ATR_BAJO 1.
- Desde el inicio del diario: 12 venta(s), 8 ganadora(s), resultado +11,18 €.

## Límites del estudio
- No se puede reconstruir el sesgo de noticias, insiders ni el calendario de resultados del pasado: la simulación usa sesgo 0. El bot real puede comprar algo menos o algo más.
- Se compra y se vende a la apertura de la vela siguiente a la señal (el bot real lo hace en los 15 minutos siguientes) y los stops se comprueban con el máximo y el mínimo de cada vela.
- Con cientos de combinaciones alguna sale bien por suerte; por eso solo cuenta lo que mejora también en validación, y conviene ver la misma propuesta varias noches seguidas antes de aplicarla.
- Comprobación del motor: 1644 de 1644 señales de ruptura coinciden con las del bot.
