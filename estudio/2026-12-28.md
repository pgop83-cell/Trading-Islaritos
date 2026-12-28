# Estudio nocturno de reglas · 2026-12-28 03:56 (hora de España)

Histórico simulado: velas de 1 hora de 25 valores entre 2024-01-30 y 2026-12-24 (730 sesiones), capital inicial 300 €, deslizamiento 0,05% por lado. Las variantes se eligen con el tramo **hasta 2026-04-07** (entrenamiento) y se comprueban con el tramo **desde 2026-04-07** (validación, lo más reciente, que el buscador no ve). Se han probado **1836** combinaciones de reglas.

## Ajuste automático de hoy (últimos 6 meses)
Se eligen reglas con lo ocurrido entre 2026-06-25 y 2026-10-24 y se comprueban con 2026-10-24 a 2026-12-24, que el buscador no ve. Se han probado 1412 combinaciones con como mucho 3 cambios cada una.

**Hoy no se cambia nada:** ninguna combinación mejora lo bastante en los 2 últimos meses sin empeorar en los 3 años (descartadas por la comprobación: 5, por el histórico largo: 0).

| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · 4 meses para elegir | 54 | +41,30 € | 1,58 | 44,4% | 5,4% | 0,22 |
| Actual · 2 últimos meses | 31 | +19,95 € | 1,44 | 58,1% | 8,2% | 0,35 |

Frenos del ajuste: máximo 3 reglas por noche, mejora mínima de 1.5 € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de 9 € en los 3 años, reglas fijadas a mano que no se tocan (Riesgo por operación %, Máx. caja por posición, minNotional), freno diario siempre puesto y marcha atrás automática si en real se pierde más del 3% desde el último cambio.

## Estudio de casi 3 años (solo informativo)

### Resumen
- **Hay una combinación que mejora en los dos tramos.** En validación pasa de +39,65 € a +173,83 € y la caída máxima de 18.4% a 16.6%.
- Cambios que propone: Velas de ruptura 4 → **3** · Puntuación mínima 2 → **0,8** · Máx. velas en cartera 14 → **21** · Posiciones a la vez 3 → **8** · Freno diario % (0 = sin) 1 → **2** · Pausa tras stop (h) 0 → **48** · Filtro de tendencia y SPY sí → **no** · Exigir un mínimo de movimiento (ATR % del precio) 0,6 → **0,3**.
- Por mitades de la validación: +80,82 € → +185,54 € y -41,17 € → -11,71 €.
- Configuración actual (perfil moderado) en todo el histórico: +75,80 € en 619 operaciones, 45.4% de aciertos, caída máxima 33.6%.
- Cambio suelto más claro: Exigir un mínimo de movimiento (ATR % del precio) 0,6 → **0** (validación +39,65 € → +84,43 €).

## Configuración actual frente a la mejor encontrada
| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · entrenamiento | 476 | +36,15 € | 1,05 | 44,7% | 33,6% | 0,05 |
| Actual · validación | 143 | +39,65 € | 1,16 | 47,6% | 18,4% | 0,12 |
| Propuesta · entrenamiento | 1210 | +317,10 € | 1,22 | 44,1% | 18% | 0,07 |
| Propuesta · validación | 472 | +173,83 € | 1,21 | 41,7% | 16,6% | 0,04 |

Factor beneficio = lo ganado entre lo perdido (más de 1 es ganar). R = resultado medido en lo que se arriesgaba hasta el stop.

### Reglas de la propuesta
| Regla | Actual | Propuesta |
|---|---|---|
| Velas de ruptura | 4 | **3** |
| Puntuación mínima | 2 | **0,8** |
| Stop (× ATR) | 3 | 3 |
| Stop máximo % | 3,5 | 3,5 |
| Objetivo (R) | 4 | 4 |
| Seguimiento (× ATR, 0 = sin) | 2 | 2 |
| Máx. velas en cartera | 14 | **21** |
| Riesgo por operación % | 2 | 2 |
| Posiciones a la vez | 3 | **8** |
| Máx. caja por posición | 60% | 60% |
| Freno diario % (0 = sin) | 1 | **2** |
| Pausa tras stop (h) | 0 | **48** |
| Filtro de tendencia y SPY | sí | **no** |
| No comprar con la ruptura de la primera vela del día | no | no |
| No comprar en la última media hora | no | no |
| Exigir un mínimo de movimiento (ATR % del precio) | 0,6 | **0,3** |
| Vender todo al cierre (no dormir con acciones) | no | no |

## Cambios de una sola regla que mejoran en los dos tramos
| Cambio | Validación: resultado | Validación: caída máx. | Entrenamiento: resultado |
|---|---|---|---|
| Exigir un mínimo de movimiento (ATR % del precio): 0,6 → 0 | +39,65 € → +84,43 € | 18.4% → 10.6% | +36,15 € → +102,74 € |
| Máx. caja por posición: 60% → 25% | +39,65 € → +98,11 € | 18.4% → 5.9% | +36,15 € → +63,86 € |
| Seguimiento (× ATR, 0 = sin): 2 → 3 | +39,65 € → +110,05 € | 18.4% → 11.6% | +36,15 € → +41,60 € |
| Pausa tras stop (h): 0 → 48 | +39,65 € → +101,39 € | 18.4% → 9.7% | +36,15 € → +48,96 € |

**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** Stop (× ATR) → 1 (-211,47 €) · Vender todo al cierre (no dormir con acciones) → sí (-198,65 €) · Máx. velas en cartera → 4 (-167,77 €) · Stop máximo % → 2 (-90,64 €).

## Reglas nuevas probadas (aún no están en el bot)
| Regla | Validación | Entrenamiento | ¿Ayuda? |
|---|---|---|---|
| No comprar con la ruptura de la primera vela del día | -45,97 € | +9,95 € | solo en lo antiguo |
| No comprar en la última media hora | +6,51 € | -8,06 € | solo en lo reciente |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0% | +44,78 € | +66,59 € | sí, en los dos tramos |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,3% | +44,78 € | +66,59 € | sí, en los dos tramos |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,5% | +19,46 € | +11,73 € | sí, en los dos tramos |
| Vender todo al cierre (no dormir con acciones) | -52,91 € | -145,74 € | no |

## Por dónde se pierde con la configuración actual (simulación, todo el histórico)
| Motivo de venta | Operaciones | Resultado |
|---|---|---|
| STOP_LOSS | 103 | -556,18 € |
| SEÑAL_BAJISTA | 181 | -245,65 € |
| FIN_DATOS | 1 | -1,53 € |
| TAKE_PROFIT | 8 | +136,54 € |
| TRAILING_STOP | 91 | +292,88 € |
| MAX_BARS_HOLD | 235 | +449,73 € |

Ventas por hueco (la acción abrió por debajo del stop): 53, con -122,46 €.

Empresas que más restan: CRM -29,10 € (23) · GOOGL -17,47 € (30) · V -17,36 € (5) · AMZN -15,63 € (34). Las que más suman: ORCL +71,90 € (65) · AAPL +33,62 € (24) · TSLA +28,74 € (27) · XOM +26,94 € (41).

## Operaciones reales del bot
- Últimas 36 h: 0 compra(s) y 0 venta(s), resultado +0,00 €.
- Desde el inicio del diario: 9 venta(s), 6 ganadora(s), resultado +11,81 €.

## Límites del estudio
- No se puede reconstruir el sesgo de noticias, insiders ni el calendario de resultados del pasado: la simulación usa sesgo 0. El bot real puede comprar algo menos o algo más.
- Se compra y se vende a la apertura de la vela siguiente a la señal (el bot real lo hace en los 15 minutos siguientes) y los stops se comprueban con el máximo y el mínimo de cada vela.
- Con cientos de combinaciones alguna sale bien por suerte; por eso solo cuenta lo que mejora también en validación, y conviene ver la misma propuesta varias noches seguidas antes de aplicarla.
- Comprobación del motor: 1644 de 1644 señales de ruptura coinciden con las del bot.
