# Estudio nocturno de reglas · 2026-12-25 04:14 (hora de España)

Histórico simulado: velas de 1 hora de 25 valores entre 2024-01-30 y 2026-12-24 (730 sesiones), capital inicial 300 €, deslizamiento 0,05% por lado. Las variantes se eligen con el tramo **hasta 2026-04-07** (entrenamiento) y se comprueban con el tramo **desde 2026-04-07** (validación, lo más reciente, que el buscador no ve). Se han probado **1918** combinaciones de reglas.

## Ajuste automático de hoy (últimos 6 meses)
Se eligen reglas con lo ocurrido entre 2026-06-25 y 2026-10-24 y se comprueban con 2026-10-24 a 2026-12-24, que el buscador no ve. Se han probado 1404 combinaciones con como mucho 3 cambios cada una.

**Hoy no se cambia nada:** ninguna combinación mejora lo bastante en los 2 últimos meses sin empeorar en los 3 años (descartadas por la comprobación: 8, por el histórico largo: 0).

| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · 4 meses para elegir | 54 | +41,30 € | 1,58 | 44,4% | 5,4% | 0,22 |
| Actual · 2 últimos meses | 31 | +19,95 € | 1,44 | 58,1% | 8,2% | 0,35 |

Frenos del ajuste: máximo 3 reglas por noche, mejora mínima de 1.5 € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de 9 € en los 3 años, reglas fijadas a mano que no se tocan (Riesgo por operación %, Máx. caja por posición, minNotional), freno diario siempre puesto y marcha atrás automática si en real se pierde más del 3% desde el último cambio.

## Estudio de casi 3 años (solo informativo)

### Resumen
- **Hay una combinación que mejora en los dos tramos.** En validación pasa de +80,10 € a +137,88 € y la caída máxima de 7.5% a 7.8%.
- Cambios que propone: Stop máximo % 3,5 → **5** · Riesgo por operación % 2 → **1,5** · Máx. caja por posición 60% → **25%**.
- Por mitades de la validación: +66,60 € → +95,63 € y +13,51 € → +42,24 €.
- Configuración actual (perfil moderado) en todo el histórico: +142,62 € en 628 operaciones, 46.2% de aciertos, caída máxima 30.5%.
- Cambio suelto más claro: Posiciones a la vez 3 → **5** (validación +80,10 € → +143,04 €).

## Configuración actual frente a la mejor encontrada
| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · entrenamiento | 481 | +62,52 € | 1,09 | 45,7% | 30,5% | 0,07 |
| Actual · validación | 147 | +80,10 € | 1,34 | 47,6% | 7,5% | 0,12 |
| Propuesta · entrenamiento | 472 | +69,93 € | 1,13 | 46,4% | 20,3% | 0,08 |
| Propuesta · validación | 150 | +137,88 € | 1,81 | 53,3% | 7,8% | 0,24 |

Factor beneficio = lo ganado entre lo perdido (más de 1 es ganar). R = resultado medido en lo que se arriesgaba hasta el stop.

### Reglas de la propuesta
| Regla | Actual | Propuesta |
|---|---|---|
| Velas de ruptura | 4 | 4 |
| Puntuación mínima | 2 | 2 |
| Stop (× ATR) | 3 | 3 |
| Stop máximo % | 3,5 | **5** |
| Objetivo (R) | 4 | 4 |
| Seguimiento (× ATR, 0 = sin) | 2 | 2 |
| Máx. velas en cartera | 14 | 14 |
| Riesgo por operación % | 2 | **1,5** |
| Posiciones a la vez | 3 | 3 |
| Máx. caja por posición | 60% | **25%** |
| Freno diario % (0 = sin) | 1 | 1 |
| Pausa tras stop (h) | 0 | 0 |
| Filtro de tendencia y SPY | sí | sí |
| No comprar con la ruptura de la primera vela del día | no | no |
| No comprar en la última media hora | no | no |
| Exigir un mínimo de movimiento (ATR % del precio) | 0,6 | 0,6 |
| Vender todo al cierre (no dormir con acciones) | no | no |

## Cambios de una sola regla que mejoran en los dos tramos
| Cambio | Validación: resultado | Validación: caída máx. | Entrenamiento: resultado |
|---|---|---|---|
| Posiciones a la vez: 3 → 5 | +80,10 € → +143,04 € | 7.5% → 11.4% | +62,52 € → +144,43 € |
| Pausa tras stop (h): 0 → 24 | +80,10 € → +82,32 € | 7.5% → 7.6% | +62,52 € → +62,79 € |

**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** Stop (× ATR) → 1 (-293,73 €) · Vender todo al cierre (no dormir con acciones) → sí (-265,38 €) · Máx. velas en cartera → 4 (-225,43 €) · Velas de ruptura → 2 (-144,54 €).

## Reglas nuevas probadas (aún no están en el bot)
| Regla | Validación | Entrenamiento | ¿Ayuda? |
|---|---|---|---|
| No comprar con la ruptura de la primera vela del día | -73,74 € | -18,93 € | no |
| No comprar en la última media hora | -33,94 € | -34,87 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0% | -1,88 € | +35,84 € | solo en lo antiguo |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,3% | -1,88 € | +35,84 € | solo en lo antiguo |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,5% | +30,64 € | -14,22 € | solo en lo reciente |
| Vender todo al cierre (no dormir con acciones) | -93,36 € | -172,02 € | no |

## Por dónde se pierde con la configuración actual (simulación, todo el histórico)
| Motivo de venta | Operaciones | Resultado |
|---|---|---|
| STOP_LOSS | 108 | -566,57 € |
| SEÑAL_BAJISTA | 176 | -259,97 € |
| FIN_DATOS | 3 | -1,46 € |
| BREAK_EVEN | 1 | -0,72 € |
| TAKE_PROFIT | 10 | +176,49 € |
| TRAILING_STOP | 93 | +303,42 € |
| MAX_BARS_HOLD | 237 | +491,43 € |

Ventas por hueco (la acción abrió por debajo del stop): 49, con -94,57 €.

Empresas que más restan: NFLX -28,78 € (85) · AMZN -27,35 € (44) · AVGO -16,40 € (29) · V -11,58 € (4). Las que más suman: ORCL +82,83 € (66) · AAPL +36,59 € (28) · TSLA +35,17 € (29) · WMT +24,70 € (27).

## Operaciones reales del bot
- Últimas 36 h: 2 compra(s) y 0 venta(s), resultado +0,00 €.
  - Compra NFLX a 64.46 € · Ruptura alcista 4v (+1.26% vs máx 63.53 · incluye 4 vela(s) del día anterior) · Umbral 2.00 · Sesgo +0.00
  - Compra NVDA a 138.63 € · Ruptura alcista 4v (+1.46% vs máx 136.64 · incluye 1 vela(s) del día anterior) · Umbral 2.00 · Sesgo +0.00
- Compras frenadas por los filtros: ATR_BAJO 23 · SIN_SALDO 11.
- Desde el inicio del diario: 9 venta(s), 6 ganadora(s), resultado +11,81 €.

## Límites del estudio
- No se puede reconstruir el sesgo de noticias, insiders ni el calendario de resultados del pasado: la simulación usa sesgo 0. El bot real puede comprar algo menos o algo más.
- Se compra y se vende a la apertura de la vela siguiente a la señal (el bot real lo hace en los 15 minutos siguientes) y los stops se comprueban con el máximo y el mínimo de cada vela.
- Con cientos de combinaciones alguna sale bien por suerte; por eso solo cuenta lo que mejora también en validación, y conviene ver la misma propuesta varias noches seguidas antes de aplicarla.
- Comprobación del motor: 1644 de 1644 señales de ruptura coinciden con las del bot.
