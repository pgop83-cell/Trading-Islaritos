# Estudio nocturno de reglas · 2026-12-20 03:00 (hora de España)

Histórico simulado: velas de 1 hora de 25 valores entre 2024-01-24 y 2026-12-18 (730 sesiones), capital inicial 1000 €, deslizamiento 0,05% por lado. Las variantes se eligen con el tramo **hasta 2026-04-01** (entrenamiento) y se comprueban con el tramo **desde 2026-04-01** (validación, lo más reciente, que el buscador no ve). Se han probado **1896** combinaciones de reglas.

## Ajuste automático de hoy (últimos 6 meses)
Se eligen reglas con lo ocurrido entre 2026-06-19 y 2026-10-18 y se comprueban con 2026-10-18 a 2026-12-18, que el buscador no ve. Se han probado 1601 combinaciones con como mucho 3 cambios cada una.

**Hoy no se cambia nada:** ninguna combinación mejora lo bastante en los 2 últimos meses sin empeorar en los 3 años (descartadas por la comprobación: 32, por el histórico largo: 0).

| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · 4 meses para elegir | 65 | +76,62 € | 1,83 | 52,3% | 3% | 0,28 |
| Actual · 2 últimos meses | 33 | +16,00 € | 1,27 | 45,5% | 3,1% | 0,14 |

Frenos del ajuste: máximo 3 reglas por noche, mejora mínima de 5 € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de 30 € en los 3 años, riesgo por operación como mucho 1%, freno diario siempre puesto y marcha atrás automática si en real se pierde más del 3% desde el último cambio.

## Estudio de casi 3 años (solo informativo)

### Resumen
- **Ninguna combinación mejora a la actual en los dos tramos a la vez**, así que hoy no se recomienda cambiar nada en bloque.
- Configuración actual (perfil moderado) en todo el histórico: +185,66 € en 735 operaciones, 46.8% de aciertos, caída máxima 10.2%.
- Cambio suelto más claro: Stop máximo % 3,5 → **2** (validación +89,37 € → +222,76 €).

## Configuración actual frente a la mejor encontrada
| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · entrenamiento | 558 | +96,29 € | 1,11 | 46,1% | 10,2% | 0,04 |
| Actual · validación | 177 | +89,37 € | 1,3 | 49,2% | 4,6% | 0,11 |

Factor beneficio = lo ganado entre lo perdido (más de 1 es ganar). R = resultado medido en lo que se arriesgaba hasta el stop.

## Cambios de una sola regla que mejoran en los dos tramos
| Cambio | Validación: resultado | Validación: caída máx. | Entrenamiento: resultado |
|---|---|---|---|
| Stop máximo %: 3,5 → 2 | +89,37 € → +222,76 € | 4.6% → 9.5% | +96,29 € → +133,83 € |
| Riesgo por operación %: 0,5 → 1 | +89,37 € → +148,07 € | 4.6% → 11% | +96,29 € → +134,57 € |
| Freno diario % (0 = sin): 1 → 2 | +89,37 € → +118,70 € | 4.6% → 6.3% | +96,29 € → +112,56 € |
| Máx. velas en cartera: 14 → 21 | +89,37 € → +91,95 € | 4.6% → 5.9% | +96,29 € → +136,72 € |
| Máx. caja por posición: 60% → 25% | +89,37 € → +99,41 € | 4.6% → 4.5% | +96,29 € → +99,78 € |

**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** Stop (× ATR) → 1 (-519,18 €) · Vender todo al cierre (no dormir con acciones) → sí (-305,71 €) · Máx. velas en cartera → 4 (-257,35 €) · No comprar con la ruptura de la primera vela del día → sí (-129,74 €).

## Reglas nuevas probadas (aún no están en el bot)
| Regla | Validación | Entrenamiento | ¿Ayuda? |
|---|---|---|---|
| No comprar con la ruptura de la primera vela del día | -31,81 € | -97,93 € | no |
| No comprar en la última media hora | +5,56 € | -16,06 € | solo en lo reciente |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0% | -36,19 € | -62,96 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,3% | -36,07 € | -62,96 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,5% | -31,18 € | +1,86 € | solo en lo antiguo |
| Vender todo al cierre (no dormir con acciones) | -71,90 € | -233,81 € | no |

## Por dónde se pierde con la configuración actual (simulación, todo el histórico)
| Motivo de venta | Operaciones | Resultado |
|---|---|---|
| STOP_LOSS | 137 | -716,43 € |
| SEÑAL_BAJISTA | 196 | -291,85 € |
| FIN_DATOS | 2 | +4,35 € |
| TAKE_PROFIT | 7 | +135,17 € |
| TRAILING_STOP | 112 | +378,39 € |
| MAX_BARS_HOLD | 281 | +676,03 € |

Ventas por hueco (la acción abrió por debajo del stop): 58, con -169,15 €.

Empresas que más restan: AMZN -42,70 € (68) · GOOGL -41,90 € (48) · AMD -10,43 € (43) · V -10,17 € (5). Las que más suman: ORCL +69,48 € (73) · BAC +44,41 € (46) · AVGO +40,79 € (42) · XOM +38,65 € (54).

## Operaciones reales del bot
- Últimas 36 h: 3 compra(s) y 3 venta(s), resultado +15,15 €.
  - XOM: +2,87 € · TAKE_PROFIT · 19.4 h · Alcanzó el objetivo · Se mantuvo 1 noche(s)
  - NFLX: +9,78 € · TAKE_PROFIT · 19.7 h · Alcanzó el objetivo · Se mantuvo 1 noche(s)
  - GOOGL: +2,50 € · MAX_BARS_HOLD (7 velas) · 23.4 h · Se agotó el tiempo máximo de permanencia · Se mantuvo 1 noche(s)
  - Compra XOM a 153.16 € · Ruptura alcista 4v (+1.28% vs máx 150.39 · incluye 4 vela(s) del día anterior) · Umbral 2.00 · Sesgo -0.10
  - Compra WMT a 122.28 € · Ruptura alcista 4v (+1.11% vs máx 120.34 · incluye 4 vela(s) del día anterior) · Umbral 2.00 · Sesgo -0.05
  - Compra NVDA a 139.95 € · Ruptura alcista 4v (+0.19% vs máx 139.84) · Umbral 2.00 · Sesgo +0.02
- Compras frenadas por los filtros: FILTRO_TENDENCIA 1 · CUPO_LLENO 42 · SIN_SALDO 7 · ATR_BAJO 1.
- Desde el inicio del diario: 4 venta(s), 3 ganadora(s), resultado +8,88 €.

## Límites del estudio
- No se puede reconstruir el sesgo de noticias, insiders ni el calendario de resultados del pasado: la simulación usa sesgo 0. El bot real puede comprar algo menos o algo más.
- Se compra y se vende a la apertura de la vela siguiente a la señal (el bot real lo hace en los 15 minutos siguientes) y los stops se comprueban con el máximo y el mínimo de cada vela.
- Con cientos de combinaciones alguna sale bien por suerte; por eso solo cuenta lo que mejora también en validación, y conviene ver la misma propuesta varias noches seguidas antes de aplicarla.
- Comprobación del motor: 1644 de 1644 señales de ruptura coinciden con las del bot.
