# Estudio nocturno de reglas · 2026-12-24 04:28 (hora de España)

Histórico simulado: velas de 1 hora de 25 valores entre 2024-01-29 y 2026-12-23 (728 sesiones), capital inicial 300 €, deslizamiento 0,05% por lado. Las variantes se eligen con el tramo **hasta 2026-04-06** (entrenamiento) y se comprueban con el tramo **desde 2026-04-06** (validación, lo más reciente, que el buscador no ve). Se han probado **1866** combinaciones de reglas.

## Ajuste automático de hoy (últimos 6 meses)
Se eligen reglas con lo ocurrido entre 2026-06-24 y 2026-10-23 y se comprueban con 2026-10-23 a 2026-12-23, que el buscador no ve. Se han probado 1416 combinaciones con como mucho 3 cambios cada una.

**Hoy no se cambia nada:** ninguna combinación mejora lo bastante en los 2 últimos meses sin empeorar en los 3 años (descartadas por la comprobación: 36, por el histórico largo: 0).

| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · 4 meses para elegir | 54 | +39,25 € | 1,64 | 44,4% | 4,5% | 0,25 |
| Actual · 2 últimos meses | 30 | +22,09 € | 1,56 | 50% | 6,2% | 0,25 |

Frenos del ajuste: máximo 3 reglas por noche, mejora mínima de 1.5 € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de 9 € en los 3 años, reglas fijadas a mano que no se tocan (Riesgo por operación %, Máx. caja por posición, minNotional), freno diario siempre puesto y marcha atrás automática si en real se pierde más del 3% desde el último cambio.

## Estudio de casi 3 años (solo informativo)

### Resumen
- **Hay una combinación que mejora en los dos tramos.** En validación pasa de +98,09 € a +144,71 € y la caída máxima de 9% a 7.7%.
- Cambios que propone: Puntuación mínima 2 → **0,55** · Riesgo por operación % 2 → **1,5** · Máx. caja por posición 60% → **40%** · Pausa tras stop (h) 0 → **12**.
- Por mitades de la validación: +74,42 € → +101,84 € y +23,66 € → +42,87 €.
- Configuración actual (perfil moderado) en todo el histórico: +157,15 € en 637 operaciones, 46.2% de aciertos, caída máxima 35.7%.
- Cambio suelto más claro: Posiciones a la vez 3 → **5** (validación +98,09 € → +142,61 €).

## Configuración actual frente a la mejor encontrada
| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · entrenamiento | 487 | +59,07 € | 1,08 | 45,8% | 34,8% | 0,05 |
| Actual · validación | 150 | +98,09 € | 1,42 | 47,3% | 9% | 0,13 |
| Propuesta · entrenamiento | 581 | +112,52 € | 1,17 | 45,6% | 20,6% | 0,07 |
| Propuesta · validación | 200 | +144,71 € | 1,5 | 50% | 7,7% | 0,14 |

Factor beneficio = lo ganado entre lo perdido (más de 1 es ganar). R = resultado medido en lo que se arriesgaba hasta el stop.

### Reglas de la propuesta
| Regla | Actual | Propuesta |
|---|---|---|
| Velas de ruptura | 4 | 4 |
| Puntuación mínima | 2 | **0,55** |
| Stop (× ATR) | 3 | 3 |
| Stop máximo % | 3,5 | 3,5 |
| Objetivo (R) | 4 | 4 |
| Seguimiento (× ATR, 0 = sin) | 2 | 2 |
| Máx. velas en cartera | 14 | 14 |
| Riesgo por operación % | 2 | **1,5** |
| Posiciones a la vez | 3 | 3 |
| Máx. caja por posición | 60% | **40%** |
| Freno diario % (0 = sin) | 1 | 1 |
| Pausa tras stop (h) | 0 | **12** |
| Filtro de tendencia y SPY | sí | sí |
| No comprar con la ruptura de la primera vela del día | no | no |
| No comprar en la última media hora | no | no |
| Exigir un mínimo de movimiento (ATR % del precio) | 0,6 | 0,6 |
| Vender todo al cierre (no dormir con acciones) | no | no |

## Cambios de una sola regla que mejoran en los dos tramos
| Cambio | Validación: resultado | Validación: caída máx. | Entrenamiento: resultado |
|---|---|---|---|
| Posiciones a la vez: 3 → 5 | +98,09 € → +142,61 € | 9% → 11.9% | +59,07 € → +150,71 € |
| Máx. caja por posición: 60% → 40% | +98,09 € → +151,03 € | 9% → 9.8% | +59,07 € → +115,88 € |
| Seguimiento (× ATR, 0 = sin): 2 → 1 | +98,09 € → +161,51 € | 9% → 8.6% | +59,07 € → +96,22 € |
| Riesgo por operación %: 2 → 1,5 | +98,09 € → +113,85 € | 9% → 11.1% | +59,07 € → +61,66 € |

**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** Stop (× ATR) → 1 (-297,56 €) · Vender todo al cierre (no dormir con acciones) → sí (-253,66 €) · Máx. velas en cartera → 4 (-245,32 €) · Velas de ruptura → 2 (-153,25 €).

## Reglas nuevas probadas (aún no están en el bot)
| Regla | Validación | Entrenamiento | ¿Ayuda? |
|---|---|---|---|
| No comprar con la ruptura de la primera vela del día | -73,23 € | -2,86 € | no |
| No comprar en la última media hora | -24,47 € | +24,86 € | solo en lo antiguo |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0% | -7,66 € | +47,94 € | solo en lo antiguo |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,3% | -7,66 € | +47,94 € | solo en lo antiguo |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,5% | +32,66 € | -6,82 € | solo en lo reciente |
| Vender todo al cierre (no dormir con acciones) | -94,58 € | -159,09 € | no |

## Por dónde se pierde con la configuración actual (simulación, todo el histórico)
| Motivo de venta | Operaciones | Resultado |
|---|---|---|
| STOP_LOSS | 114 | -589,58 € |
| SEÑAL_BAJISTA | 174 | -268,02 € |
| BREAK_EVEN | 1 | -0,72 € |
| FIN_DATOS | 3 | +2,26 € |
| TAKE_PROFIT | 10 | +205,16 € |
| TRAILING_STOP | 96 | +311,73 € |
| MAX_BARS_HOLD | 239 | +496,33 € |

Ventas por hueco (la acción abrió por debajo del stop): 49, con -86,75 €.

Empresas que más restan: NFLX -20,50 € (85) · AVGO -19,15 € (31) · GOOGL -15,69 € (29) · AMD -14,31 € (53). Las que más suman: ORCL +80,14 € (65) · TSLA +62,48 € (31) · NVDA +42,60 € (81) · AAPL +38,10 € (27).

## Operaciones reales del bot
- Últimas 36 h: 4 compra(s) y 3 venta(s), resultado +4,41 €.
  - XOM: +5,98 € · MAX_BARS_HOLD (14 velas) · 95.5 h · Se agotó el tiempo máximo de permanencia · Se mantuvo 4 noche(s)
  - NFLX: +0,04 € · REINICIO · 23.0 h · Vendida para reiniciar la cartera, no por una señal · Se mantuvo 1 noche(s)
  - XOM: -1,61 € · REINICIO · 23.0 h · Vendida para reiniciar la cartera, no por una señal · Entrada muy estirada: 3.4% sobre la EMA21 · Se mantuvo 1 noche(s)
  - Compra XOM a 159.14 € · Ruptura alcista 4v (+1.83% vs máx 156.35 · incluye 4 vela(s) del día anterior) · Umbral 2.00 · Sesgo +0.07
  - Compra NFLX a 63.8 € · Ruptura alcista 4v (+0.90% vs máx 63.19 · incluye 4 vela(s) del día anterior) · Umbral 2.00 · Sesgo +0.00
  - Compra NFLX a 64.46 € · Ruptura alcista 4v (+1.26% vs máx 63.53 · incluye 4 vela(s) del día anterior) · Umbral 2.00 · Sesgo +0.00
  - Compra NVDA a 138.63 € · Ruptura alcista 4v (+1.46% vs máx 136.64 · incluye 1 vela(s) del día anterior) · Umbral 2.00 · Sesgo +0.00
- Compras frenadas por los filtros: ATR_BAJO 8 · SIN_SALDO 7 · FILTRO_TENDENCIA 2.
- Desde el inicio del diario: 9 venta(s), 6 ganadora(s), resultado +11,81 €.

## Límites del estudio
- No se puede reconstruir el sesgo de noticias, insiders ni el calendario de resultados del pasado: la simulación usa sesgo 0. El bot real puede comprar algo menos o algo más.
- Se compra y se vende a la apertura de la vela siguiente a la señal (el bot real lo hace en los 15 minutos siguientes) y los stops se comprueban con el máximo y el mínimo de cada vela.
- Con cientos de combinaciones alguna sale bien por suerte; por eso solo cuenta lo que mejora también en validación, y conviene ver la misma propuesta varias noches seguidas antes de aplicarla.
- Comprobación del motor: 1632 de 1632 señales de ruptura coinciden con las del bot.
