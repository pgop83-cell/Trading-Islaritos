# Estudio nocturno de reglas · 2026-12-31 04:46 (hora de España)

Histórico simulado: velas de 1 hora de 25 valores entre 2024-02-02 y 2026-12-30 (730 sesiones), capital inicial 300 €, deslizamiento 0,05% por lado. Las variantes se eligen con el tramo **hasta 2026-04-10** (entrenamiento) y se comprueban con el tramo **desde 2026-04-10** (validación, lo más reciente, que el buscador no ve). Se han probado **1839** combinaciones de reglas.

## Ajuste automático de hoy (últimos 6 meses)
Se eligen reglas con lo ocurrido entre 2026-07-01 y 2026-10-30 y se comprueban con 2026-10-30 a 2026-12-30, que el buscador no ve. Se han probado 1429 combinaciones con como mucho 3 cambios cada una.

**Hoy no se cambia nada:** ninguna combinación mejora lo bastante en los 2 últimos meses sin empeorar en los 3 años (descartadas por la comprobación: 7, por el histórico largo: 0).

| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · 4 meses para elegir | 57 | +50,04 € | 1,71 | 45,6% | 5,2% | 0,25 |
| Actual · 2 últimos meses | 29 | +8,20 € | 1,2 | 58,6% | 8,3% | 0,22 |

Frenos del ajuste: máximo 3 reglas por noche, mejora mínima de 1.5 € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de 9 € en los 3 años, reglas fijadas a mano que no se tocan (Riesgo por operación %, Máx. caja por posición, minNotional), freno diario siempre puesto y marcha atrás automática si en real se pierde más del 3% desde el último cambio.

## Estudio de casi 3 años (solo informativo)

### Resumen
- **Hay una combinación que mejora en los dos tramos.** En validación pasa de +99,80 € a +113,79 € y la caída máxima de 7.4% a 7.8%.
- Cambios que propone: Máx. caja por posición 60% → **25%** · Pausa tras stop (h) 0 → **48**.
- Por mitades de la validación: +78,78 € → +82,45 € y +21,02 € → +31,34 €.
- Configuración actual (perfil moderado) en todo el histórico: +146,59 € en 625 operaciones, 46.2% de aciertos, caída máxima 30.8%.

## Configuración actual frente a la mejor encontrada
| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · entrenamiento | 482 | +46,79 € | 1,07 | 45,6% | 30,5% | 0,05 |
| Actual · validación | 143 | +99,80 € | 1,45 | 48,3% | 7,4% | 0,13 |
| Propuesta · entrenamiento | 498 | +46,84 € | 1,07 | 47,6% | 27,3% | 0,06 |
| Propuesta · validación | 155 | +113,79 € | 1,51 | 48,4% | 7,8% | 0,16 |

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
| Máx. velas en cartera | 14 | 14 |
| Riesgo por operación % | 2 | 2 |
| Posiciones a la vez | 3 | 3 |
| Máx. caja por posición | 60% | **25%** |
| Freno diario % (0 = sin) | 1 | 1 |
| Pausa tras stop (h) | 0 | **48** |
| Filtro de tendencia y SPY | sí | sí |
| No comprar con la ruptura de la primera vela del día | no | no |
| No comprar en la última media hora | no | no |
| Exigir un mínimo de movimiento (ATR % del precio) | 0,6 | 0,6 |
| Vender todo al cierre (no dormir con acciones) | no | no |

## Cambios de una sola regla que mejoran en los dos tramos
Ninguno.

**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** Stop (× ATR) → 1 (-287,21 €) · Vender todo al cierre (no dormir con acciones) → sí (-272,59 €) · Máx. velas en cartera → 4 (-245,56 €) · Stop máximo % → 2 (-167,96 €).

## Reglas nuevas probadas (aún no están en el bot)
| Regla | Validación | Entrenamiento | ¿Ayuda? |
|---|---|---|---|
| No comprar con la ruptura de la primera vela del día | -91,11 € | -71,86 € | no |
| No comprar en la última media hora | -54,45 € | -24,12 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0% | -22,26 € | +48,33 € | solo en lo antiguo |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,3% | -22,26 € | +48,33 € | solo en lo antiguo |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,5% | -45,70 € | -1,45 € | no |
| Vender todo al cierre (no dormir con acciones) | -120,10 € | -152,49 € | no |

## Por dónde se pierde con la configuración actual (simulación, todo el histórico)
| Motivo de venta | Operaciones | Resultado |
|---|---|---|
| STOP_LOSS | 104 | -535,08 € |
| SEÑAL_BAJISTA | 174 | -256,09 € |
| TAKE_PROFIT | 9 | +169,89 € |
| TRAILING_STOP | 95 | +301,91 € |
| MAX_BARS_HOLD | 243 | +465,97 € |

Ventas por hueco (la acción abrió por debajo del stop): 50, con -93,75 €.

Empresas que más restan: NFLX -34,27 € (83) · AMZN -20,80 € (40) · V -17,36 € (5) · KO -11,20 € (15). Las que más suman: ORCL +82,11 € (63) · AAPL +23,29 € (26) · TSLA +19,44 € (28) · AMD +18,91 € (52).

## Operaciones reales del bot
- Últimas 36 h: 0 compra(s) y 1 venta(s), resultado -1,69 €.
  - NVDA: -1,69 € · SEÑAL_BAJISTA · 21.0 h · Ruptura bajista con la posición en pérdida: se vendió antes de tocar el stop · Compra en la última hora de sesión (se arrastra la noche) · Se mantuvo 1 noche(s)
- Compras frenadas por los filtros: FILTRO_MERCADO 3.
- Desde el inicio del diario: 12 venta(s), 8 ganadora(s), resultado +11,18 €.

## Límites del estudio
- No se puede reconstruir el sesgo de noticias, insiders ni el calendario de resultados del pasado: la simulación usa sesgo 0. El bot real puede comprar algo menos o algo más.
- Se compra y se vende a la apertura de la vela siguiente a la señal (el bot real lo hace en los 15 minutos siguientes) y los stops se comprueban con el máximo y el mínimo de cada vela.
- Con cientos de combinaciones alguna sale bien por suerte; por eso solo cuenta lo que mejora también en validación, y conviene ver la misma propuesta varias noches seguidas antes de aplicarla.
- Comprobación del motor: 1644 de 1644 señales de ruptura coinciden con las del bot.
