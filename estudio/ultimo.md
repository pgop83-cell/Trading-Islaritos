# Estudio nocturno de reglas · 2026-12-29 05:43 (hora de España)

Histórico simulado: velas de 1 hora de 25 valores entre 2024-01-31 y 2026-12-28 (730 sesiones), capital inicial 300 €, deslizamiento 0,05% por lado. Las variantes se eligen con el tramo **hasta 2026-04-08** (entrenamiento) y se comprueban con el tramo **desde 2026-04-08** (validación, lo más reciente, que el buscador no ve). Se han probado **1906** combinaciones de reglas.

## Ajuste automático de hoy (últimos 6 meses)
Se eligen reglas con lo ocurrido entre 2026-06-29 y 2026-10-28 y se comprueban con 2026-10-28 a 2026-12-28, que el buscador no ve. Se han probado 1402 combinaciones con como mucho 3 cambios cada una.

**Hoy no se cambia nada:** ninguna combinación mejora lo bastante en los 2 últimos meses sin empeorar en los 3 años (descartadas por la comprobación: 6, por el histórico largo: 0).

| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · 4 meses para elegir | 56 | +55,27 € | 1,85 | 46,4% | 5,2% | 0,28 |
| Actual · 2 últimos meses | 30 | +5,68 € | 1,13 | 56,7% | 8,3% | 0,2 |

Frenos del ajuste: máximo 3 reglas por noche, mejora mínima de 1.5 € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de 9 € en los 3 años, reglas fijadas a mano que no se tocan (Riesgo por operación %, Máx. caja por posición, minNotional), freno diario siempre puesto y marcha atrás automática si en real se pierde más del 3% desde el último cambio.

## Estudio de casi 3 años (solo informativo)

### Resumen
- **Hay una combinación que mejora en los dos tramos.** En validación pasa de +59,11 € a +136,72 € y la caída máxima de 14.4% a 15.5%.
- Cambios que propone: Máx. velas en cartera 14 → **21** · Máx. caja por posición 60% → **40%** · Freno diario % (0 = sin) 1 → **2** · Pausa tras stop (h) 0 → **24** · Filtro de tendencia y SPY sí → **no** · Exigir un mínimo de movimiento (ATR % del precio) 0,6 → **0,5**.
- Por mitades de la validación: +72,33 € → +143,45 € y -13,22 € → -6,73 €.
- Configuración actual (perfil moderado) en todo el histórico: +89,26 € en 611 operaciones, 45.7% de aciertos, caída máxima 28.2%.
- Cambio suelto más claro: Filtro de tendencia y SPY sí → **no** (validación +59,11 € → +63,56 €).

## Configuración actual frente a la mejor encontrada
| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · entrenamiento | 469 | +30,16 € | 1,05 | 44,6% | 28,2% | 0,03 |
| Actual · validación | 142 | +59,11 € | 1,25 | 49,3% | 14,4% | 0,15 |
| Propuesta · entrenamiento | 721 | +321,01 € | 1,29 | 47,3% | 21% | 0,1 |
| Propuesta · validación | 300 | +136,72 € | 1,2 | 42% | 15,5% | 0,02 |

Factor beneficio = lo ganado entre lo perdido (más de 1 es ganar). R = resultado medido en lo que se arriesgaba hasta el stop.

### Reglas de la propuesta
| Regla | Actual | Propuesta |
|---|---|---|
| Velas de ruptura | 4 | 4 |
| Puntuación mínima | 2 | 2 |
| Stop (× ATR) | 3 | 3 |
| Stop máximo % | 3,5 | 3,5 |
| Objetivo (R) | 4 | 4 |
| Seguimiento (× ATR, 0 = sin) | 2 | 2 |
| Máx. velas en cartera | 14 | **21** |
| Riesgo por operación % | 2 | 2 |
| Posiciones a la vez | 3 | 3 |
| Máx. caja por posición | 60% | **40%** |
| Freno diario % (0 = sin) | 1 | **2** |
| Pausa tras stop (h) | 0 | **24** |
| Filtro de tendencia y SPY | sí | **no** |
| No comprar con la ruptura de la primera vela del día | no | no |
| No comprar en la última media hora | no | no |
| Exigir un mínimo de movimiento (ATR % del precio) | 0,6 | **0,5** |
| Vender todo al cierre (no dormir con acciones) | no | no |

## Cambios de una sola regla que mejoran en los dos tramos
| Cambio | Validación: resultado | Validación: caída máx. | Entrenamiento: resultado |
|---|---|---|---|
| Filtro de tendencia y SPY: sí → no | +59,11 € → +63,56 € | 14.4% → 12.7% | +30,16 € → +115,45 € |
| No comprar en la última media hora: no → sí | +59,11 € → +81,28 € | 14.4% → 9.4% | +30,16 € → +81,99 € |
| Seguimiento (× ATR, 0 = sin): 2 → 1 | +59,11 € → +84,83 € | 14.4% → 13.8% | +30,16 € → +76,58 € |
| Exigir un mínimo de movimiento (ATR % del precio): 0,6 → 0 | +59,11 € → +105,95 € | 14.4% → 9.1% | +30,16 € → +50,30 € |
| Máx. caja por posición: 60% → 25% | +59,11 € → +96,10 € | 14.4% → 6.7% | +30,16 € → +58,58 € |
| Pausa tras stop (h): 0 → 48 | +59,11 € → +98,28 € | 14.4% → 10.8% | +30,16 € → +54,60 € |

**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** Stop (× ATR) → 1 (-233,13 €) · Vender todo al cierre (no dormir con acciones) → sí (-212,21 €) · Máx. velas en cartera → 4 (-185,09 €) · Stop máximo % → 2 (-109,09 €).

## Reglas nuevas probadas (aún no están en el bot)
| Regla | Validación | Entrenamiento | ¿Ayuda? |
|---|---|---|---|
| No comprar con la ruptura de la primera vela del día | -48,00 € | -56,41 € | no |
| No comprar en la última media hora | +22,17 € | +51,83 € | sí, en los dos tramos |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0% | +46,84 € | +20,14 € | sí, en los dos tramos |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,3% | +46,84 € | +20,14 € | sí, en los dos tramos |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,5% | -3,93 € | +17,63 € | solo en lo antiguo |
| Vender todo al cierre (no dormir con acciones) | -72,37 € | -139,85 € | no |

## Por dónde se pierde con la configuración actual (simulación, todo el histórico)
| Motivo de venta | Operaciones | Resultado |
|---|---|---|
| STOP_LOSS | 107 | -520,44 € |
| SEÑAL_BAJISTA | 170 | -233,42 € |
| BREAK_EVEN | 1 | -1,37 € |
| FIN_DATOS | 1 | +2,52 € |
| TAKE_PROFIT | 7 | +129,19 € |
| TRAILING_STOP | 88 | +286,44 € |
| MAX_BARS_HOLD | 237 | +426,34 € |

Ventas por hueco (la acción abrió por debajo del stop): 55, con -120,12 €.

Empresas que más restan: GOOGL -35,81 € (34) · AVGO -25,31 € (33) · CRM -12,16 € (23) · V -11,58 € (4). Las que más suman: TSLA +57,13 € (19) · ORCL +53,19 € (65) · AAPL +44,42 € (23) · XOM +33,07 € (41).

## Operaciones reales del bot
- Últimas 36 h: 1 compra(s) y 2 venta(s), resultado +1,06 €.
  - NVDA: +0,02 € · TRAILING_STOP (hueco) · 116.0 h · Hueco bajista: abrió por debajo del stop y se vendió a la apertura · Salida por stop de seguimiento tras ir a favor · Se mantuvo 5 noche(s)
  - NFLX: +1,04 € · MAX_BARS_HOLD (14 velas) · 123.0 h · Se agotó el tiempo máximo de permanencia · Se mantuvo 5 noche(s)
  - Compra NVDA a 141.9 € · Ruptura alcista 4v (+0.56% vs máx 141.12) · Umbral 2.00 · Sesgo +0.05
- Compras frenadas por los filtros: FILTRO_TENDENCIA 2.
- Desde el inicio del diario: 11 venta(s), 8 ganadora(s), resultado +12,87 €.

## Límites del estudio
- No se puede reconstruir el sesgo de noticias, insiders ni el calendario de resultados del pasado: la simulación usa sesgo 0. El bot real puede comprar algo menos o algo más.
- Se compra y se vende a la apertura de la vela siguiente a la señal (el bot real lo hace en los 15 minutos siguientes) y los stops se comprueban con el máximo y el mínimo de cada vela.
- Con cientos de combinaciones alguna sale bien por suerte; por eso solo cuenta lo que mejora también en validación, y conviene ver la misma propuesta varias noches seguidas antes de aplicarla.
- Comprobación del motor: 1644 de 1644 señales de ruptura coinciden con las del bot.
