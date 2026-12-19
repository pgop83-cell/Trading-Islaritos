# Estudio nocturno de reglas · 2026-12-19 09:01 (hora de España)

Histórico simulado: velas de 1 hora de 25 valores entre 2024-01-24 y 2026-12-18 (730 sesiones), capital inicial 1000 €, deslizamiento 0,05% por lado. Las variantes se eligen con el tramo **hasta 2026-04-01** (entrenamiento) y se comprueban con el tramo **desde 2026-04-01** (validación, lo más reciente, que el buscador no ve). Se han probado **1941** combinaciones de reglas.

## Ajuste automático de hoy (últimos 6 meses)
Se eligen reglas con lo ocurrido entre 2026-06-19 y 2026-10-18 y se comprueban con 2026-10-18 a 2026-12-18, que el buscador no ve. Se han probado 1613 combinaciones con como mucho 3 cambios cada una.

**Aplicado en el bot:** Seguimiento (× ATR, 0 = sin) 0 → **2** · Máx. caja por posición 25% → **60%**.

| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · 4 meses para elegir | 63 | +45,56 € | 1,51 | 46% | 3,1% | 0,25 |
| Actual · 2 últimos meses | 31 | +8,01 € | 1,13 | 35,5% | 3,8% | 0,1 |
| Nueva · 4 meses para elegir | 65 | +76,62 € | 1,83 | 52,3% | 3% | 0,28 |
| Nueva · 2 últimos meses | 33 | +16,00 € | 1,27 | 45,5% | 3,1% | 0,14 |

En los casi 3 años de histórico: actual +119,45 € (caída máx. 9.7%), nueva +185,66 € (caída máx. 10.2%).

Frenos del ajuste: máximo 3 reglas por noche, mejora mínima de 5 € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de 30 € en los 3 años, riesgo por operación como mucho 1%, freno diario siempre puesto y marcha atrás automática si en real se pierde más del 3% desde el último cambio.

## Estudio de casi 3 años (solo informativo)

### Resumen
- **Hay una combinación que mejora en los dos tramos.** En validación pasa de +35,54 € a +72,60 € y la caída máxima de 5.3% a 3.1%.
- Cambios que propone: Stop máximo % 3,5 → **5** · Máx. velas en cartera 14 → **7**.
- Por mitades de la validación: +49,44 € → +70,04 € y -13,90 € → +2,55 €.
- Configuración actual (perfil moderado) en todo el histórico: +119,45 € en 698 operaciones, 43.8% de aciertos, caída máxima 9.7%.
- Cambio suelto más claro: Riesgo por operación % 0,5 → **1** (validación +35,54 € → +211,35 €).

## Configuración actual frente a la mejor encontrada
| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · entrenamiento | 539 | +83,91 € | 1,1 | 44% | 9,7% | 0,04 |
| Actual · validación | 159 | +35,54 € | 1,13 | 43,4% | 5,3% | 0,09 |
| Propuesta · entrenamiento | 692 | +137,30 € | 1,18 | 50,1% | 7,9% | 0,05 |
| Propuesta · validación | 211 | +72,60 € | 1,3 | 52,6% | 3,1% | 0,08 |

Factor beneficio = lo ganado entre lo perdido (más de 1 es ganar). R = resultado medido en lo que se arriesgaba hasta el stop.

### Reglas de la propuesta
| Regla | Actual | Propuesta |
|---|---|---|
| Velas de ruptura | 4 | 4 |
| Puntuación mínima | 2 | 2 |
| Stop (× ATR) | 3 | 3 |
| Stop máximo % | 3,5 | **5** |
| Objetivo (R) | 4 | 4 |
| Seguimiento (× ATR, 0 = sin) | 0 | 0 |
| Máx. velas en cartera | 14 | **7** |
| Riesgo por operación % | 0,5 | 0,5 |
| Posiciones a la vez | 3 | 3 |
| Máx. caja por posición | 25% | 25% |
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
| Riesgo por operación %: 0,5 → 1 | +35,54 € → +211,35 € | 5.3% → 10.4% | +83,91 € → +95,96 € |
| Máx. velas en cartera: 14 → 10 | +35,54 € → +63,87 € | 5.3% → 7.9% | +83,91 € → +147,30 € |
| Seguimiento (× ATR, 0 = sin): 0 → 2 | +35,54 € → +99,41 € | 5.3% → 4.5% | +83,91 € → +99,78 € |
| Posiciones a la vez: 3 → 5 | +35,54 € → +60,19 € | 5.3% → 6.9% | +83,91 € → +108,98 € |
| Freno diario % (0 = sin): 1 → 2 | +35,54 € → +36,12 € | 5.3% → 5.6% | +83,91 € → +85,02 € |

**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** Stop (× ATR) → 1 (-341,43 €) · Vender todo al cierre (no dormir con acciones) → sí (-236,61 €) · Máx. velas en cartera → 4 (-181,94 €) · Exigir un mínimo de movimiento (ATR % del precio) → 0,5 (-68,47 €).

## Reglas nuevas probadas (aún no están en el bot)
| Regla | Validación | Entrenamiento | ¿Ayuda? |
|---|---|---|---|
| No comprar con la ruptura de la primera vela del día | -11,08 € | -17,63 € | no |
| No comprar en la última media hora | +17,54 € | -10,16 € | solo en lo reciente |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0% | -9,74 € | -2,67 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,3% | -21,44 € | +3,32 € | solo en lo antiguo |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,5% | -44,71 € | -23,76 € | no |
| Vender todo al cierre (no dormir con acciones) | -17,63 € | -218,98 € | no |

## Por dónde se pierde con la configuración actual (simulación, todo el histórico)
| Motivo de venta | Operaciones | Resultado |
|---|---|---|
| STOP_LOSS | 125 | -632,87 € |
| SEÑAL_BAJISTA | 214 | -192,80 € |
| BREAK_EVEN | 26 | -18,70 € |
| FIN_DATOS | 1 | +0,91 € |
| TAKE_PROFIT | 6 | +90,17 € |
| MAX_BARS_HOLD | 326 | +872,74 € |

Ventas por hueco (la acción abrió por debajo del stop): 38, con -233,35 €.

Empresas que más restan: AMZN -49,60 € (66) · GOOGL -36,57 € (46) · NFLX -33,07 € (77) · V -10,41 € (3). Las que más suman: ORCL +61,76 € (72) · AVGO +37,43 € (38) · NVDA +30,81 € (98) · BAC +26,29 € (48).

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
