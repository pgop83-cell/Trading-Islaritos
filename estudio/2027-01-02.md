# Estudio nocturno de reglas · 2027-01-02 04:33 (hora de España)

Histórico simulado: velas de 1 hora de 25 valores entre 2024-02-05 y 2026-12-31 (730 sesiones), capital inicial 300 €, deslizamiento 0,05% por lado. Las variantes se eligen con el tramo **hasta 2026-04-13** (entrenamiento) y se comprueban con el tramo **desde 2026-04-13** (validación, lo más reciente, que el buscador no ve). Se han probado **1911** combinaciones de reglas.

## Ajuste automático de hoy (últimos 6 meses)
Se eligen reglas con lo ocurrido entre 2026-07-02 y 2026-10-31 y se comprueban con 2026-10-31 a 2026-12-31, que el buscador no ve. Se han probado 1422 combinaciones con como mucho 3 cambios cada una.

**Hoy no se cambia nada:** ninguna combinación mejora lo bastante en los 2 últimos meses sin empeorar en los 3 años (descartadas por la comprobación: 9, por el histórico largo: 0).

| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · 4 meses para elegir | 57 | +50,04 € | 1,71 | 45,6% | 5,2% | 0,25 |
| Actual · 2 últimos meses | 29 | +8,20 € | 1,2 | 58,6% | 8,3% | 0,22 |

Frenos del ajuste: máximo 3 reglas por noche, mejora mínima de 1.5 € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de 9 € en los 3 años, reglas fijadas a mano que no se tocan (Riesgo por operación %, Máx. caja por posición, minNotional), freno diario siempre puesto y marcha atrás automática si en real se pierde más del 3% desde el último cambio.

## Estudio de casi 3 años (solo informativo)

### Resumen
- **Hay una combinación que mejora en los dos tramos.** En validación pasa de +99,73 € a +110,43 € y la caída máxima de 7.4% a 8.2%.
- Cambios que propone: Stop máximo % 3,5 → **5** · Seguimiento (× ATR, 0 = sin) 2 → **0** · Máx. velas en cartera 14 → **21** · Máx. caja por posición 60% → **40%** · Freno diario % (0 = sin) 1 → **2**.
- Por mitades de la validación: +78,71 € → +89,19 € y +21,02 € → +21,23 €.
- Configuración actual (perfil moderado) en todo el histórico: +145,66 € en 622 operaciones, 46.5% de aciertos, caída máxima 32.3%.

## Configuración actual frente a la mejor encontrada
| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · entrenamiento | 480 | +45,93 € | 1,06 | 46% | 32% | 0,05 |
| Actual · validación | 142 | +99,73 € | 1,45 | 47,9% | 7,4% | 0,13 |
| Propuesta · entrenamiento | 433 | +110,89 € | 1,19 | 42,5% | 13% | 0,06 |
| Propuesta · validación | 146 | +110,43 € | 1,45 | 44,5% | 8,2% | 0,16 |

Factor beneficio = lo ganado entre lo perdido (más de 1 es ganar). R = resultado medido en lo que se arriesgaba hasta el stop.

### Reglas de la propuesta
| Regla | Actual | Propuesta |
|---|---|---|
| Velas de ruptura | 4 | 4 |
| Puntuación mínima | 2 | 2 |
| Stop (× ATR) | 3 | 3 |
| Stop máximo % | 3,5 | **5** |
| Objetivo (R) | 4 | 4 |
| Seguimiento (× ATR, 0 = sin) | 2 | **0** |
| Máx. velas en cartera | 14 | **21** |
| Riesgo por operación % | 2 | 2 |
| Posiciones a la vez | 3 | 3 |
| Máx. caja por posición | 60% | **40%** |
| Freno diario % (0 = sin) | 1 | **2** |
| Pausa tras stop (h) | 0 | 0 |
| Filtro de tendencia y SPY | sí | sí |
| No comprar con la ruptura de la primera vela del día | no | no |
| No comprar en la última media hora | no | no |
| Exigir un mínimo de movimiento (ATR % del precio) | 0,6 | 0,6 |
| Vender todo al cierre (no dormir con acciones) | no | no |

## Cambios de una sola regla que mejoran en los dos tramos
Ninguno.

**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** Stop (× ATR) → 1 (-293,19 €) · Vender todo al cierre (no dormir con acciones) → sí (-271,68 €) · Máx. velas en cartera → 4 (-238,23 €) · Stop máximo % → 2 (-169,53 €).

## Reglas nuevas probadas (aún no están en el bot)
| Regla | Validación | Entrenamiento | ¿Ayuda? |
|---|---|---|---|
| No comprar con la ruptura de la primera vela del día | -97,45 € | +1,76 € | solo en lo antiguo |
| No comprar en la última media hora | -59,96 € | -1,81 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0% | -17,02 € | +52,30 € | solo en lo antiguo |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,3% | -17,02 € | +52,30 € | solo en lo antiguo |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,5% | +17,82 € | -2,61 € | solo en lo reciente |
| Vender todo al cierre (no dormir con acciones) | -118,89 € | -152,79 € | no |

## Por dónde se pierde con la configuración actual (simulación, todo el histórico)
| Motivo de venta | Operaciones | Resultado |
|---|---|---|
| STOP_LOSS | 105 | -533,85 € |
| SEÑAL_BAJISTA | 181 | -275,19 € |
| BREAK_EVEN | 1 | -0,72 € |
| TAKE_PROFIT | 8 | +152,79 € |
| TRAILING_STOP | 93 | +310,43 € |
| MAX_BARS_HOLD | 234 | +492,20 € |

Ventas por hueco (la acción abrió por debajo del stop): 47, con -82,20 €.

Empresas que más restan: NFLX -30,28 € (86) · AMZN -18,81 € (37) · V -17,36 € (5) · AVGO -13,50 € (28). Las que más suman: ORCL +90,56 € (65) · NVDA +41,34 € (88) · AAPL +28,11 € (25) · HD +26,39 € (7).

## Operaciones reales del bot
- Últimas 36 h: 0 compra(s) y 0 venta(s), resultado +0,00 €.
- Compras frenadas por los filtros: FILTRO_MERCADO 6.
- Desde el inicio del diario: 12 venta(s), 8 ganadora(s), resultado +11,18 €.

## Límites del estudio
- No se puede reconstruir el sesgo de noticias, insiders ni el calendario de resultados del pasado: la simulación usa sesgo 0. El bot real puede comprar algo menos o algo más.
- Se compra y se vende a la apertura de la vela siguiente a la señal (el bot real lo hace en los 15 minutos siguientes) y los stops se comprueban con el máximo y el mínimo de cada vela.
- Con cientos de combinaciones alguna sale bien por suerte; por eso solo cuenta lo que mejora también en validación, y conviene ver la misma propuesta varias noches seguidas antes de aplicarla.
- Comprobación del motor: 1644 de 1644 señales de ruptura coinciden con las del bot.
