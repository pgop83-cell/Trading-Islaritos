# Estudio nocturno de reglas · 2026-12-21 03:20 (hora de España)

Histórico simulado: velas de 1 hora de 25 valores entre 2024-01-24 y 2026-12-18 (730 sesiones), capital inicial 1000 €, deslizamiento 0,05% por lado. Las variantes se eligen con el tramo **hasta 2026-04-01** (entrenamiento) y se comprueban con el tramo **desde 2026-04-01** (validación, lo más reciente, que el buscador no ve). Se han probado **1915** combinaciones de reglas.

## Ajuste automático de hoy (últimos 6 meses)
Se eligen reglas con lo ocurrido entre 2026-06-19 y 2026-10-18 y se comprueban con 2026-10-18 a 2026-12-18, que el buscador no ve. Se han probado 1604 combinaciones con como mucho 3 cambios cada una.

**Hoy no se cambia nada:** ninguna combinación mejora lo bastante en los 2 últimos meses sin empeorar en los 3 años (descartadas por la comprobación: 33, por el histórico largo: 0).

| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · 4 meses para elegir | 65 | +76,62 € | 1,83 | 52,3% | 3% | 0,28 |
| Actual · 2 últimos meses | 33 | +16,00 € | 1,27 | 45,5% | 3,1% | 0,14 |

Frenos del ajuste: máximo 3 reglas por noche, mejora mínima de 5 € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de 30 € en los 3 años, riesgo por operación como mucho 1%, freno diario siempre puesto y marcha atrás automática si en real se pierde más del 3% desde el último cambio.

## Estudio de casi 3 años (solo informativo)

### Resumen
- **Hay una combinación que mejora en los dos tramos.** En validación pasa de +190,54 € a +233,52 € y la caída máxima de 5% a 5%.
- Cambios que propone: Stop máximo % 3,5 → **5**.
- Por mitades de la validación: +190,90 € → +211,42 € y -0,35 € → +22,10 €.
- Configuración actual (perfil moderado) en todo el histórico: +317,52 € en 763 operaciones, 48% de aciertos, caída máxima 11%.
- Cambio suelto más claro: Riesgo por operación % 0,5 → **1** (validación +190,54 € → +228,40 €).

## Configuración actual frente a la mejor encontrada
| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · entrenamiento | 564 | +126,98 € | 1,14 | 46,5% | 11% | 0,05 |
| Actual · validación | 199 | +190,54 € | 1,54 | 52,3% | 5% | 0,18 |
| Propuesta · entrenamiento | 547 | +138,92 € | 1,16 | 45,7% | 10,3% | 0,06 |
| Propuesta · validación | 194 | +233,52 € | 1,76 | 55,7% | 5% | 0,22 |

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
| Riesgo por operación % | 0,5 | 0,5 |
| Posiciones a la vez | 3 | 3 |
| Máx. caja por posición | 60% | 60% |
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
| Riesgo por operación %: 0,5 → 1 | +190,54 € → +228,40 € | 5% → 10.2% | +126,98 € → +223,58 € |
| Stop máximo %: 3,5 → 5 | +190,54 € → +233,52 € | 5% → 5% | +126,98 € → +138,92 € |

**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** Stop (× ATR) → 1 (-650,74 €) · Vender todo al cierre (no dormir con acciones) → sí (-444,55 €) · Máx. velas en cartera → 4 (-332,17 €) · No comprar con la ruptura de la primera vela del día → sí (-227,27 €).

## Reglas nuevas probadas (aún no están en el bot)
| Regla | Validación | Entrenamiento | ¿Ayuda? |
|---|---|---|---|
| No comprar con la ruptura de la primera vela del día | -155,94 € | -71,34 € | no |
| No comprar en la última media hora | -94,19 € | -6,23 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0% | -157,54 € | -64,37 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,3% | -157,42 € | -64,37 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,5% | -123,58 € | -2,86 € | no |
| Vender todo al cierre (no dormir con acciones) | -171,58 € | -272,97 € | no |

## Por dónde se pierde con la configuración actual (simulación, todo el histórico)
| Motivo de venta | Operaciones | Resultado |
|---|---|---|
| STOP_LOSS | 140 | -754,09 € |
| SEÑAL_BAJISTA | 198 | -302,93 € |
| FIN_DATOS | 3 | +5,13 € |
| TAKE_PROFIT | 9 | +181,82 € |
| TRAILING_STOP | 121 | +428,21 € |
| MAX_BARS_HOLD | 292 | +759,38 € |

Ventas por hueco (la acción abrió por debajo del stop): 60, con -157,82 €.

Empresas que más restan: AMZN -42,88 € (66) · HD -12,28 € (10) · V -7,75 € (8) · GOOGL +1,23 € (52). Las que más suman: ORCL +93,83 € (76) · XOM +44,95 € (55) · AAPL +41,57 € (41) · NVDA +40,30 € (104).

## Operaciones reales del bot
- Últimas 36 h: 0 compra(s) y 0 venta(s), resultado +0,00 €.
- Desde el inicio del diario: 4 venta(s), 3 ganadora(s), resultado +8,88 €.

## Límites del estudio
- No se puede reconstruir el sesgo de noticias, insiders ni el calendario de resultados del pasado: la simulación usa sesgo 0. El bot real puede comprar algo menos o algo más.
- Se compra y se vende a la apertura de la vela siguiente a la señal (el bot real lo hace en los 15 minutos siguientes) y los stops se comprueban con el máximo y el mínimo de cada vela.
- Con cientos de combinaciones alguna sale bien por suerte; por eso solo cuenta lo que mejora también en validación, y conviene ver la misma propuesta varias noches seguidas antes de aplicarla.
- Comprobación del motor: 1644 de 1644 señales de ruptura coinciden con las del bot.
