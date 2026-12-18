# Estudio nocturno de reglas · 2026-12-18 09:26 (hora de España)

Histórico simulado: velas de 1 hora de 25 valores entre 2024-01-23 y 2026-12-17 (728 sesiones), capital inicial 1000 €, deslizamiento 0,05% por lado. Las variantes se eligen con el tramo **hasta 2026-03-30** (entrenamiento) y se comprueban con el tramo **desde 2026-03-30** (validación, lo más reciente, que el buscador no ve). Se han probado **1932** combinaciones de reglas.

## Resumen
- **Hay una combinación que mejora en los dos tramos.** En validación pasa de +4,19 € a +31,18 € y la caída máxima de 18.1% a 8.9%.
- Cambios que propone: Velas de ruptura 2 → **4** · Puntuación mínima 0,8 → **2** · Stop (× ATR) 1,5 → **3** · Objetivo (R) 2 → **4** · Seguimiento (× ATR, 0 = sin) 2 → **0** · Riesgo por operación % 1 → **0,5** · Posiciones a la vez 5 → **3** · Máx. caja por posición 40% → **25%** · Freno diario % (0 = sin) 2 → **1** · Pausa tras stop (h) 24 → **48** · Exigir un mínimo de movimiento (ATR % del precio) 0 → **0,5**.
- Por mitades de la validación: +87,81 € → +103,60 € y -83,63 € → -72,42 €.
- Configuración actual (perfil moderado) en todo el histórico: -427,23 € en 2013 operaciones, 39.9% de aciertos, caída máxima 48%.
- Cambio suelto más claro: Stop (× ATR) 1,5 → **2** (validación +4,19 € → +21,85 €).

## Configuración actual frente a la mejor encontrada
| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · entrenamiento | 1621 | -431,41 € | 0,8 | 38,8% | 45,7% | -0,1 |
| Actual · validación | 392 | +4,19 € | 1,01 | 44,6% | 18,1% | 0,01 |
| Propuesta · entrenamiento | 801 | +115,62 € | 1,13 | 50,1% | 7,9% | 0,03 |
| Propuesta · validación | 241 | +31,18 € | 1,09 | 49,8% | 8,9% | 0,04 |

Factor beneficio = lo ganado entre lo perdido (más de 1 es ganar). R = resultado medido en lo que se arriesgaba hasta el stop.

### Reglas de la propuesta
| Regla | Actual | Propuesta |
|---|---|---|
| Velas de ruptura | 2 | **4** |
| Puntuación mínima | 0,8 | **2** |
| Stop (× ATR) | 1,5 | **3** |
| Stop máximo % | 3,5 | 3,5 |
| Objetivo (R) | 2 | **4** |
| Seguimiento (× ATR, 0 = sin) | 2 | **0** |
| Máx. velas en cartera | 7 | 7 |
| Riesgo por operación % | 1 | **0,5** |
| Posiciones a la vez | 5 | **3** |
| Máx. caja por posición | 40% | **25%** |
| Freno diario % (0 = sin) | 2 | **1** |
| Pausa tras stop (h) | 24 | **48** |
| Filtro de tendencia y SPY | sí | sí |
| No comprar con la ruptura de la primera vela del día | no | no |
| No comprar en la última media hora | no | no |
| Exigir un mínimo de movimiento (ATR % del precio) | 0 | **0,5** |
| Vender todo al cierre (no dormir con acciones) | no | no |

## Cambios de una sola regla que mejoran en los dos tramos
| Cambio | Validación: resultado | Validación: caída máx. | Entrenamiento: resultado |
|---|---|---|---|
| Stop (× ATR): 1,5 → 2 | +4,19 € → +21,85 € | 18.1% → 21.1% | -431,41 € → -333,63 € |
| Objetivo (R): 2 → 2,5 | +4,19 € → +10,25 € | 18.1% → 21.7% | -431,41 € → -342,64 € |
| Máx. velas en cartera: 7 → 10 | +4,19 € → +10,53 € | 18.1% → 14.7% | -431,41 € → -380,95 € |

**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** Filtro de tendencia y SPY → no (-236,60 €) · Vender todo al cierre (no dormir con acciones) → sí (-201,81 €) · Stop (× ATR) → 1 (-193,32 €) · Máx. velas en cartera → 4 (-127,49 €).

## Reglas nuevas probadas (aún no están en el bot)
| Regla | Validación | Entrenamiento | ¿Ayuda? |
|---|---|---|---|
| No comprar con la ruptura de la primera vela del día | -55,51 € | +28,12 € | solo en lo antiguo |
| No comprar en la última media hora | -15,21 € | +0,20 € | solo en lo antiguo |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,3% | +19,41 € | -19,80 € | solo en lo reciente |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,5% | +27,28 € | -31,36 € | solo en lo reciente |
| Vender todo al cierre (no dormir con acciones) | -77,80 € | -124,03 € | no |

## Por dónde se pierde con la configuración actual (simulación, todo el histórico)
| Motivo de venta | Operaciones | Resultado |
|---|---|---|
| STOP_LOSS | 561 | -1811,42 € |
| SEÑAL_BAJISTA | 543 | -531,94 € |
| BREAK_EVEN | 89 | -66,18 € |
| FIN_DATOS | 3 | +7,74 € |
| TRAILING_STOP | 79 | +29,42 € |
| MAX_BARS_HOLD | 479 | +638,28 € |
| TAKE_PROFIT | 259 | +1306,88 € |

Ventas por hueco (la acción abrió por debajo del stop): 215, con -787,85 €.

Empresas que más restan: JPM -50,60 € (118) · HD -45,93 € (66) · AVGO -45,10 € (121) · NVDA -43,63 € (169). Las que más suman: ORCL +26,46 € (162) · UNH +9,09 € (73) · QQQ +8,81 € (2) · LLY +1,45 € (6).

## Operaciones reales del bot
- Últimas 36 h: 3 compra(s) y 0 venta(s), resultado +0,00 €.
  - Compra NFLX a 60.38 € · Ruptura alcista 2v (+0.26% vs máx 60.39) · Umbral 0.80 · Sesgo -0.38
  - Compra GOOGL a 280.225 € · Ruptura alcista 2v (+0.22% vs máx 279.00) · Umbral 0.80 · Sesgo -0.10
  - Compra XOM a 150.16 € · Ruptura alcista 2v (+0.15% vs máx 150.13) · Umbral 0.80 · Sesgo -0.15
- Compras frenadas por los filtros: FILTRO_TENDENCIA 3 · SIN_SALDO 5.
- Desde el inicio del diario: 1 venta(s), 0 ganadora(s), resultado -6,27 €.

## Límites del estudio
- No se puede reconstruir el sesgo de noticias, insiders ni el calendario de resultados del pasado: la simulación usa sesgo 0. El bot real puede comprar algo menos o algo más.
- Se compra y se vende a la apertura de la vela siguiente a la señal (el bot real lo hace en los 15 minutos siguientes) y los stops se comprueban con el máximo y el mínimo de cada vela.
- Con cientos de combinaciones alguna sale bien por suerte; por eso solo cuenta lo que mejora también en validación, y conviene ver la misma propuesta varias noches seguidas antes de aplicarla.
- Comprobación del motor: 1632 de 1632 señales de ruptura coinciden con las del bot.
