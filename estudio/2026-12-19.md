# Estudio nocturno de reglas · 2026-12-19 08:44 (hora de España)

Histórico simulado: velas de 1 hora de 25 valores entre 2024-01-24 y 2026-12-18 (730 sesiones), capital inicial 1000 €, deslizamiento 0,05% por lado. Las variantes se eligen con el tramo **hasta 2026-04-01** (entrenamiento) y se comprueban con el tramo **desde 2026-04-01** (validación, lo más reciente, que el buscador no ve). Se han probado **1843** combinaciones de reglas.

## Ajuste automático de hoy (últimos 6 meses)
Se eligen reglas con lo ocurrido entre 2026-06-19 y 2026-10-18 y se comprueban con 2026-10-18 a 2026-12-18, que el buscador no ve. Se han probado 1612 combinaciones con como mucho 3 cambios cada una.

**Aplicado en el bot:** Máx. velas en cartera 7 → **14** · Pausa tras stop (h) 48 → **0** · Exigir un mínimo de movimiento (ATR % del precio) 0,5 → **0,6**.

| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · 4 meses para elegir | 93 | +2,28 € | 1,02 | 47,3% | 3,8% | 0,03 |
| Actual · 2 últimos meses | 39 | +2,47 € | 1,05 | 53,8% | 3,5% | 0,05 |
| Nueva · 4 meses para elegir | 63 | +45,56 € | 1,51 | 46% | 3,1% | 0,25 |
| Nueva · 2 últimos meses | 31 | +8,01 € | 1,13 | 35,5% | 3,8% | 0,1 |

En los casi 3 años de histórico: actual +145,78 € (caída máx. 8.6%), nueva +119,45 € (caída máx. 9.7%).

Frenos del ajuste: máximo 3 reglas por noche, mejora mínima de 5 € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de 30 € en los 3 años, riesgo por operación como mucho 1%, freno diario siempre puesto y marcha atrás automática si en real se pierde más del 3% desde el último cambio.

## Estudio de casi 3 años (solo informativo)

### Resumen
- **Hay una combinación que mejora en los dos tramos.** En validación pasa de +33,72 € a +303,28 € y la caída máxima de 8.6% a 10.4%.
- Cambios que propone: Puntuación mínima 2 → **1,5** · Stop (× ATR) 3 → **2,5** · Objetivo (R) 4 → **3** · Seguimiento (× ATR, 0 = sin) 0 → **3** · Máx. velas en cartera 7 → **14** · Riesgo por operación % 0,5 → **1,5** · Posiciones a la vez 3 → **5** · Máx. caja por posición 25% → **60%** · Pausa tras stop (h) 48 → **24** · Filtro de tendencia y SPY sí → **no** · Exigir un mínimo de movimiento (ATR % del precio) 0,5 → **0**.
- Por mitades de la validación: +97,92 € → +197,17 € y -64,20 € → +106,10 €.
- Configuración actual (perfil moderado) en todo el histórico: +145,78 € en 1043 operaciones, 50.3% de aciertos, caída máxima 8.6%.
- Cambio suelto más claro: Máx. velas en cartera 7 → **21** (validación +33,72 € → +131,27 €).

## Configuración actual frente a la mejor encontrada
| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · entrenamiento | 798 | +112,06 € | 1,13 | 50,1% | 8% | 0,03 |
| Actual · validación | 245 | +33,72 € | 1,1 | 51% | 8,6% | 0,04 |
| Propuesta · entrenamiento | 1259 | +391,83 € | 1,11 | 42,2% | 20,5% | 0,03 |
| Propuesta · validación | 467 | +303,28 € | 1,18 | 40,9% | 10,4% | 0,09 |

Factor beneficio = lo ganado entre lo perdido (más de 1 es ganar). R = resultado medido en lo que se arriesgaba hasta el stop.

### Reglas de la propuesta
| Regla | Actual | Propuesta |
|---|---|---|
| Velas de ruptura | 4 | 4 |
| Puntuación mínima | 2 | **1,5** |
| Stop (× ATR) | 3 | **2,5** |
| Stop máximo % | 3,5 | 3,5 |
| Objetivo (R) | 4 | **3** |
| Seguimiento (× ATR, 0 = sin) | 0 | **3** |
| Máx. velas en cartera | 7 | **14** |
| Riesgo por operación % | 0,5 | **1,5** |
| Posiciones a la vez | 3 | **5** |
| Máx. caja por posición | 25% | **60%** |
| Freno diario % (0 = sin) | 1 | 1 |
| Pausa tras stop (h) | 48 | **24** |
| Filtro de tendencia y SPY | sí | **no** |
| No comprar con la ruptura de la primera vela del día | no | no |
| No comprar en la última media hora | no | no |
| Exigir un mínimo de movimiento (ATR % del precio) | 0,5 | **0** |
| Vender todo al cierre (no dormir con acciones) | no | no |

## Cambios de una sola regla que mejoran en los dos tramos
| Cambio | Validación: resultado | Validación: caída máx. | Entrenamiento: resultado |
|---|---|---|---|
| Máx. velas en cartera: 7 → 21 | +33,72 € → +131,27 € | 8.6% → 7.1% | +112,06 € → +133,71 € |
| Seguimiento (× ATR, 0 = sin): 0 → 2 | +33,72 € → +36,19 € | 8.6% → 8.1% | +112,06 € → +116,88 € |

**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** Stop (× ATR) → 1,5 (-357,71 €) · Vender todo al cierre (no dormir con acciones) → sí (-294,61 €) · Stop máximo % → 2 (-250,27 €) · Máx. velas en cartera → 4 (-233,49 €).

## Reglas nuevas probadas (aún no están en el bot)
| Regla | Validación | Entrenamiento | ¿Ayuda? |
|---|---|---|---|
| No comprar con la ruptura de la primera vela del día | -4,77 € | -147,44 € | no |
| No comprar en la última media hora | -59,03 € | -8,14 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0% | +2,95 € | -105,69 € | solo en lo reciente |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,3% | +5,31 € | -108,98 € | solo en lo reciente |
| Vender todo al cierre (no dormir con acciones) | -19,18 € | -275,43 € | no |

## Por dónde se pierde con la configuración actual (simulación, todo el histórico)
| Motivo de venta | Operaciones | Resultado |
|---|---|---|
| STOP_LOSS | 122 | -589,39 € |
| SEÑAL_BAJISTA | 128 | -217,86 € |
| BREAK_EVEN | 9 | -4,32 € |
| FIN_DATOS | 1 | +0,91 € |
| TAKE_PROFIT | 5 | +69,99 € |
| MAX_BARS_HOLD | 778 | +886,45 € |

Ventas por hueco (la acción abrió por debajo del stop): 34, con -218,36 €.

Empresas que más restan: JPM -41,49 € (59) · AMZN -33,54 € (90) · V -19,99 € (29) · AMD -9,94 € (51). Las que más suman: ORCL +74,15 € (88) · CRM +49,08 € (51) · AAPL +32,27 € (65) · WMT +30,92 € (68).

## Operaciones reales del bot
- Últimas 36 h: 6 compra(s) y 3 venta(s), resultado +15,15 €.
  - XOM: +2,87 € · TAKE_PROFIT · 19.4 h · Alcanzó el objetivo · Se mantuvo 1 noche(s)
  - NFLX: +9,78 € · TAKE_PROFIT · 19.7 h · Alcanzó el objetivo · Se mantuvo 1 noche(s)
  - GOOGL: +2,50 € · MAX_BARS_HOLD (7 velas) · 23.4 h · Se agotó el tiempo máximo de permanencia · Se mantuvo 1 noche(s)
  - Compra NFLX a 60.38 € · Ruptura alcista 2v (+0.26% vs máx 60.39) · Umbral 0.80 · Sesgo -0.38
  - Compra GOOGL a 280.225 € · Ruptura alcista 2v (+0.22% vs máx 279.00) · Umbral 0.80 · Sesgo -0.10
  - Compra XOM a 150.16 € · Ruptura alcista 2v (+0.15% vs máx 150.13) · Umbral 0.80 · Sesgo -0.15
  - Compra XOM a 153.16 € · Ruptura alcista 4v (+1.28% vs máx 150.39 · incluye 4 vela(s) del día anterior) · Umbral 2.00 · Sesgo -0.10
  - Compra WMT a 122.28 € · Ruptura alcista 4v (+1.11% vs máx 120.34 · incluye 4 vela(s) del día anterior) · Umbral 2.00 · Sesgo -0.05
  - Compra NVDA a 139.95 € · Ruptura alcista 4v (+0.19% vs máx 139.84) · Umbral 2.00 · Sesgo +0.02
- Compras frenadas por los filtros: FILTRO_TENDENCIA 4 · SIN_SALDO 12 · CUPO_LLENO 42 · ATR_BAJO 1.
- Desde el inicio del diario: 4 venta(s), 3 ganadora(s), resultado +8,88 €.

## Límites del estudio
- No se puede reconstruir el sesgo de noticias, insiders ni el calendario de resultados del pasado: la simulación usa sesgo 0. El bot real puede comprar algo menos o algo más.
- Se compra y se vende a la apertura de la vela siguiente a la señal (el bot real lo hace en los 15 minutos siguientes) y los stops se comprueban con el máximo y el mínimo de cada vela.
- Con cientos de combinaciones alguna sale bien por suerte; por eso solo cuenta lo que mejora también en validación, y conviene ver la misma propuesta varias noches seguidas antes de aplicarla.
- Comprobación del motor: 1644 de 1644 señales de ruptura coinciden con las del bot.
