# Resumen de operaciones

Actualizado: 2026-12-18 17:04 (hora de España). Se rehace solo en cada venta a partir de `diario_operaciones.jsonl`.

- Operaciones cerradas: **3** (2 ganadoras, 1 perdedoras, 67% de aciertos)
- Resultado total: **6.38 €** · ganancia media 6.32 € · pérdida media -6.27 €
- R medio por operación: 1.17 (1R = lo que se arriesgaba hasta el stop inicial)
- Tiempo medio en cartera: 19.6 h
- Señales de compra frenadas por los filtros: 37

### Por motivo de venta

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| SEÑAL_BAJISTA | 1 | 0% | -6.27 | -0.5 | 19.6 |
| TAKE_PROFIT | 2 | 100% | 12.65 | 2 | 19.6 |

### Por empresa

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| XOM | 1 | 100% | 2.87 | 1.99 | 19.4 |
| NFLX | 2 | 50% | 3.51 | 0.75 | 19.7 |

### Por hora de compra (minutos desde la apertura)

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| — | 1 | 0% | -6.27 | -0.5 | 19.6 |
| ≥ 330 | 2 | 100% | 12.65 | 2 | 19.6 |

### Por sesgo de noticias al comprar

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| -0.35 a 0 | 2 | 50% | -3.4 | 0.74 | 19.5 |
| < -0.35 | 1 | 100% | 9.78 | 2.01 | 19.7 |

### Por distancia sobre la EMA21 al comprar (%)

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| — | 1 | 0% | -6.27 | -0.5 | 19.6 |
| < 1 | 1 | 100% | 2.87 | 1.99 | 19.4 |
| 1 a 2 | 1 | 100% | 9.78 | 2.01 | 19.7 |

### Por puntuación de la señal

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| 1 a 1.5 | 1 | 0% | -6.27 | -0.5 | 19.6 |
| 1.5 a 2.5 | 1 | 100% | 2.87 | 1.99 | 19.4 |
| ≥ 2.5 | 1 | 100% | 9.78 | 2.01 | 19.7 |

### Por noches en cartera

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| 1 | 3 | 67% | 6.38 | 1.17 | 19.6 |

### Pistas

- Rupturas que nunca fueron a favor (máx. < 0,25R) y acabaron en pérdida: 0
- Operaciones que llegaron a +1R y acabaron sin ganar: 0
- Señales frenadas por filtro: FILTRO_MERCADO 12, FILTRO_TENDENCIA 4, SIN_SALDO 5, CUPO_LLENO 16

### Últimas 10 ventas

| Venta (España) | Empresa | Resultado € | R | Horas | Motivo | Diagnóstico |
|---|---|---|---|---|---|---|
| 2026-12-18 17:01 | NFLX | 9.78 | 2.01 | 19.7 | TAKE_PROFIT | Alcanzó el objetivo · Se mantuvo 1 noche(s) |
| 2026-12-18 17:01 | XOM | 2.87 | 1.99 | 19.45 | TAKE_PROFIT | Alcanzó el objetivo · Se mantuvo 1 noche(s) |
| 2026-12-15 17:29 | NFLX | -6.27 | -0.5 | 19.63 | SEÑAL_BAJISTA | Ruptura bajista con la posición en pérdida: se vendió antes de tocar el stop · Se mantuvo 1 noche(s) |
