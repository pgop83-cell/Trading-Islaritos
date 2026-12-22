# Estudio nocturno de reglas · 2026-12-22 04:59 (hora de España)

Histórico simulado: velas de 1 hora de 25 valores entre 2024-01-25 y 2026-12-21 (730 sesiones), capital inicial 1000 €, deslizamiento 0,05% por lado. Las variantes se eligen con el tramo **hasta 2026-04-02** (entrenamiento) y se comprueban con el tramo **desde 2026-04-02** (validación, lo más reciente, que el buscador no ve). Se han probado **1877** combinaciones de reglas.

## Ajuste automático de hoy (últimos 6 meses)
Se eligen reglas con lo ocurrido entre 2026-06-22 y 2026-10-21 y se comprueban con 2026-10-21 a 2026-12-21, que el buscador no ve. Se han probado 1598 combinaciones con como mucho 3 cambios cada una.

**Hoy no se cambia nada:** ninguna combinación mejora lo bastante en los 2 últimos meses sin empeorar en los 3 años (descartadas por la comprobación: 0, por el histórico largo: 0).

| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · 4 meses para elegir | 0 | +0,00 € | 0 | 0% | 0% | 0 |
| Actual · 2 últimos meses | 0 | +0,00 € | 0 | 0% | 0% | 0 |

Frenos del ajuste: máximo 3 reglas por noche, mejora mínima de 5 € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de 30 € en los 3 años, riesgo por operación como mucho 1%, freno diario siempre puesto y marcha atrás automática si en real se pierde más del 3% desde el último cambio.

## Estudio de casi 3 años (solo informativo)

### Resumen
- **Hay una combinación que mejora en los dos tramos.** En validación pasa de +164,45 € a +186,33 € y la caída máxima de 4.9% a 5.5%.
- Cambios que propone: Freno diario % (0 = sin) 1 → **0**.
- Por mitades de la validación: +176,89 € → +189,34 € y -12,44 € → -3,01 €.
- Configuración actual (perfil moderado) en todo el histórico: +284,14 € en 752 operaciones, 47.7% de aciertos, caída máxima 11.6%.
- Cambio suelto más claro: Riesgo por operación % 0,5 → **1** (validación +164,45 € → +242,75 €).

## Configuración actual frente a la mejor encontrada
| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |
|---|---|---|---|---|---|---|
| Actual · entrenamiento | 563 | +119,69 € | 1,13 | 46,2% | 11,6% | 0,05 |
| Actual · validación | 189 | +164,45 € | 1,49 | 52,4% | 4,9% | 0,18 |
| Propuesta · entrenamiento | 566 | +136,39 € | 1,15 | 46,3% | 10,2% | 0,05 |
| Propuesta · validación | 198 | +186,33 € | 1,5 | 51,5% | 5,5% | 0,18 |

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
| Riesgo por operación % | 0,5 | 0,5 |
| Posiciones a la vez | 3 | 3 |
| Máx. caja por posición | 60% | 60% |
| Freno diario % (0 = sin) | 1 | **0** |
| Pausa tras stop (h) | 0 | 0 |
| Filtro de tendencia y SPY | sí | sí |
| No comprar con la ruptura de la primera vela del día | no | no |
| No comprar en la última media hora | no | no |
| Exigir un mínimo de movimiento (ATR % del precio) | 0,6 | 0,6 |
| Vender todo al cierre (no dormir con acciones) | no | no |

## Cambios de una sola regla que mejoran en los dos tramos
| Cambio | Validación: resultado | Validación: caída máx. | Entrenamiento: resultado |
|---|---|---|---|
| Riesgo por operación %: 0,5 → 1 | +164,45 € → +242,75 € | 4.9% → 10.2% | +119,69 € → +226,02 € |
| Stop máximo %: 3,5 → 2 | +164,45 € → +201,67 € | 4.9% → 9.4% | +119,69 € → +160,20 € |
| Freno diario % (0 = sin): 1 → 2 | +164,45 € → +193,80 € | 4.9% → 4.9% | +119,69 € → +136,39 € |
| Pausa tras stop (h): 0 → 12 | +164,45 € → +203,01 € | 4.9% → 4.9% | +119,69 € → +126,06 € |
| Máx. caja por posición: 60% → 40% | +164,45 € → +201,12 € | 4.9% → 5% | +119,69 € → +126,04 € |

**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** Stop (× ATR) → 1 (-608,89 €) · Vender todo al cierre (no dormir con acciones) → sí (-409,62 €) · Máx. velas en cartera → 4 (-307,04 €) · Exigir un mínimo de movimiento (ATR % del precio) → 0 (-195,45 €).

## Reglas nuevas probadas (aún no están en el bot)
| Regla | Validación | Entrenamiento | ¿Ayuda? |
|---|---|---|---|
| No comprar con la ruptura de la primera vela del día | -124,03 € | -65,53 € | no |
| No comprar en la última media hora | -63,28 € | +1,54 € | solo en lo antiguo |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0% | -108,43 € | -87,02 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,3% | -108,30 € | -87,02 € | no |
| Exigir un mínimo de movimiento (ATR % del precio) ≥ 0,5% | -92,49 € | +2,19 € | solo en lo antiguo |
| Vender todo al cierre (no dormir con acciones) | -147,06 € | -262,56 € | no |

## Por dónde se pierde con la configuración actual (simulación, todo el histórico)
| Motivo de venta | Operaciones | Resultado |
|---|---|---|
| STOP_LOSS | 139 | -748,23 € |
| SEÑAL_BAJISTA | 194 | -283,76 € |
| FIN_DATOS | 1 | +7,77 € |
| TAKE_PROFIT | 7 | +135,17 € |
| TRAILING_STOP | 117 | +408,36 € |
| MAX_BARS_HOLD | 294 | +764,83 € |

Ventas por hueco (la acción abrió por debajo del stop): 59, con -168,49 €.

Empresas que más restan: AMZN -42,88 € (66) · HD -15,21 € (9) · V -12,37 € (6) · UNH -8,50 € (6). Las que más suman: ORCL +76,57 € (74) · XOM +45,19 € (55) · BAC +41,99 € (42) · AAPL +39,02 € (40).

## Operaciones reales del bot
- Últimas 36 h: 0 compra(s) y 2 venta(s), resultado -1,48 €.
  - WMT: -2,19 € · STOP_LOSS · 70.8 h · Nunca fue a favor: la ruptura falló desde el principio (¿entrada tardía o falsa ruptura?) · Se compró con contexto de noticias negativo (-0.05) · Se mantuvo 3 noche(s)
  - NVDA: +0,71 € · TRAILING_STOP · 71.0 h · Salida por stop de seguimiento tras ir a favor · Se mantuvo 3 noche(s)
- Desde el inicio del diario: 6 venta(s), 4 ganadora(s), resultado +7,40 €.

## Límites del estudio
- No se puede reconstruir el sesgo de noticias, insiders ni el calendario de resultados del pasado: la simulación usa sesgo 0. El bot real puede comprar algo menos o algo más.
- Se compra y se vende a la apertura de la vela siguiente a la señal (el bot real lo hace en los 15 minutos siguientes) y los stops se comprueban con el máximo y el mínimo de cada vela.
- Con cientos de combinaciones alguna sale bien por suerte; por eso solo cuenta lo que mejora también en validación, y conviene ver la misma propuesta varias noches seguidas antes de aplicarla.
- Comprobación del motor: 1644 de 1644 señales de ruptura coinciden con las del bot.
