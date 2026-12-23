# Estudio nocturno de reglas · 2026-12-23 04:25 (hora de España)

Histórico simulado: velas de 1 hora de 25 valores entre 2024-01-26 y 2026-12-22 (730 sesiones), capital inicial 1000 €, deslizamiento 0,05% por lado. Las variantes se eligen con el tramo **hasta 2026-04-06** (entrenamiento) y se comprueban con el tramo **desde 2026-04-06** (validación, lo más reciente, que el buscador no ve). Se han probado **1939** combinaciones de reglas.

## Ajuste automático de hoy (últimos 6 meses)
Se eligen reglas con lo ocurrido entre 2026-06-23 y 2026-10-22 y se comprueban con 2026-10-22 a 2026-12-22, que el buscador no ve. Se han probado 1586 combinaciones con como mucho 3 cambios cada una.

**Hoy no se cambia nada:** ninguna combinación mejora lo bastante en los 2 últimos meses sin empeorar en los 3 años (descartadas por la comprobación: 0, por el histórico largo: 0).

| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · 4 meses para elegir | 0 | +0,00 € | 0 | 0% | 0% | 0 |
| Actual · 2 últimos meses | 0 | +0,00 € | 0 | 0% | 0% | 0 |

Frenos del ajuste: máximo 3 reglas por noche, mejora mínima de 5 € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de 30 € en los 3 años, riesgo por operación como mucho 1%, freno diario siempre puesto y marcha atrás automática si en real se pierde más del 3% desde el último cambio.

## Estudio de casi 3 años (solo informativo)

### Resumen
- **Hay una combinación que mejora en los dos tramos.** En validación pasa de +199,04 € a +242,91 € y la caída máxima de 4.9% a 5%.
- Cambios que propone: Stop máximo % 3,5 → **5**.
- Por mitades de la validación: +182,45 € → +214,05 € y +16,59 € → +28,86 €.
- Configuración actual (perfil moderado) en todo el histórico: +332,98 € en 765 operaciones, 48% de aciertos, caída máxima 10.8%.
- Cambio suelto más claro: Riesgo por operación % 0,5 → **1** (validación +199,04 € → +232,11 €).

## Configuración actual frente a la mejor encontrada
| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · entrenamiento | 567 | +133,94 € | 1,15 | 46,4% | 10,8% | 0,06 |
| Actual · validación | 198 | +199,04 € | 1,56 | 52,5% | 4,9% | 0,19 |
| Propuesta · entrenamiento | 547 | +140,28 € | 1,16 | 45,7% | 10,3% | 0,06 |
| Propuesta · validación | 194 | +242,91 € | 1,78 | 54,6% | 5% | 0,22 |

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
| Riesgo por operación %: 0,5 → 1 | +199,04 € → +232,11 € | 4.9% → 9.4% | +133,94 € → +239,25 € |
| Stop máximo %: 3,5 → 5 | +199,04 € → +242,91 € | 4.9% → 5% | +133,94 € → +140,28 € |

**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** Stop (× ATR) → 1 (-683,18 €) · Vender todo al cierre (no dormir con acciones) → sí (-459,80 €) · Máx. velas en cartera → 4 (-345,88 €) · No comprar con la ruptura de la primera vela del día → sí (-243,82 €).

## Reglas nuevas probadas (aún no están en el bot)
| Regla | Validación | Entrenamiento | ¿Ayuda? |
|---|---|---|---|
| No comprar con la ruptura de la primera vela del día | -168,05 € | -75,78 € | no |
| No comprar en la última media hora | -103,38 € | -10,58 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0% | -145,15 € | -98,23 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,3% | -145,03 € | -98,23 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,5% | -127,13 € | -9,23 € | no |
| Vender todo al cierre (no dormir con acciones) | -183,35 € | -276,46 € | no |

## Por dónde se pierde con la configuración actual (simulación, todo el histórico)
| Motivo de venta | Operaciones | Resultado |
|---|---|---|
| STOP_LOSS | 140 | -757,25 € |
| SEÑAL_BAJISTA | 195 | -302,14 € |
| FIN_DATOS | 3 | -3,32 € |
| TAKE_PROFIT | 9 | +178,26 € |
| TRAILING_STOP | 122 | +435,01 € |
| MAX_BARS_HOLD | 296 | +782,42 € |

Ventas por hueco (la acción abrió por debajo del stop): 58, con -154,42 €.

Empresas que más restan: AMZN -36,96 € (65) · HD -18,37 € (11) · V -10,35 € (7) · KO -8,97 € (17). Las que más suman: ORCL +80,56 € (76) · XOM +53,43 € (56) · NVDA +49,06 € (104) · AAPL +41,26 € (42).

## Operaciones reales del bot
- Últimas 36 h: 2 compra(s) y 2 venta(s), resultado +6,69 €.
  - NVDA: +0,71 € · TRAILING_STOP · 71.0 h · Salida por stop de seguimiento tras ir a favor · Se mantuvo 3 noche(s)
  - XOM: +5,98 € · MAX_BARS_HOLD (14 velas) · 95.5 h · Se agotó el tiempo máximo de permanencia · Se mantuvo 4 noche(s)
  - Compra XOM a 159.14 € · Ruptura alcista 4v (+1.83% vs máx 156.35 · incluye 4 vela(s) del día anterior) · Umbral 2.00 · Sesgo +0.07
  - Compra NFLX a 63.8 € · Ruptura alcista 4v (+0.90% vs máx 63.19 · incluye 4 vela(s) del día anterior) · Umbral 2.00 · Sesgo +0.00
- Compras frenadas por los filtros: FILTRO_TENDENCIA 1 · SIN_SALDO 4 · ATR_BAJO 3.
- Desde el inicio del diario: 7 venta(s), 5 ganadora(s), resultado +13,38 €.

## Límites del estudio
- No se puede reconstruir el sesgo de noticias, insiders ni el calendario de resultados del pasado: la simulación usa sesgo 0. El bot real puede comprar algo menos o algo más.
- Se compra y se vende a la apertura de la vela siguiente a la señal (el bot real lo hace en los 15 minutos siguientes) y los stops se comprueban con el máximo y el mínimo de cada vela.
- Con cientos de combinaciones alguna sale bien por suerte; por eso solo cuenta lo que mejora también en validación, y conviene ver la misma propuesta varias noches seguidas antes de aplicarla.
- Comprobación del motor: 1644 de 1644 señales de ruptura coinciden con las del bot.
