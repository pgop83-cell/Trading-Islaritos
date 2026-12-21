# Resumen de operaciones

Actualizado: 2026-12-21 15:49 (hora de España). Se rehace solo en cada venta a partir de `diario_operaciones.jsonl`.

- Operaciones cerradas: **5** (3 ganadoras, 2 perdedoras, 60% de aciertos)
- Resultado total: **6.69 €** · ganancia media 5.05 € · pérdida media -4.23 €
- R medio por operación: 0.62 (1R = lo que se arriesgaba hasta el stop inicial)
- Tiempo medio en cartera: 30.6 h
- Señales de compra frenadas por los filtros: 71

### Por motivo de venta

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| SEÑAL_BAJISTA | 1 | 0% | -6.27 | -0.5 | 19.6 |
| STOP_LOSS | 1 | 0% | -2.19 | -1 | 70.8 |
| MAX_BARS_HOLD | 1 | 100% | 2.5 | 0.6 | 23.4 |
| TAKE_PROFIT | 2 | 100% | 12.65 | 2 | 19.6 |

### Por empresa

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| WMT | 1 | 0% | -2.19 | -1 | 70.8 |
| GOOGL | 1 | 100% | 2.5 | 0.6 | 23.4 |
| XOM | 1 | 100% | 2.87 | 1.99 | 19.4 |
| NFLX | 2 | 50% | 3.51 | 0.75 | 19.7 |

### Por hora de compra (minutos desde la apertura)

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| — | 1 | 0% | -6.27 | -0.5 | 19.6 |
| 60 a 180 | 1 | 0% | -2.19 | -1 | 70.8 |
| ≥ 330 | 3 | 100% | 15.15 | 1.53 | 20.9 |

### Por sesgo de noticias al comprar

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| -0.35 a 0 | 4 | 50% | -3.09 | 0.27 | 33.3 |
| < -0.35 | 1 | 100% | 9.78 | 2.01 | 19.7 |

### Por distancia sobre la EMA21 al comprar (%)

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| — | 1 | 0% | -6.27 | -0.5 | 19.6 |
| < 1 | 2 | 50% | 0.68 | 0.49 | 45.1 |
| ≥ 3 | 1 | 100% | 2.5 | 0.6 | 23.4 |
| 1 a 2 | 1 | 100% | 9.78 | 2.01 | 19.7 |

### Por puntuación de la señal

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| 1 a 1.5 | 1 | 0% | -6.27 | -0.5 | 19.6 |
| 1.5 a 2.5 | 2 | 100% | 5.37 | 1.29 | 21.4 |
| ≥ 2.5 | 2 | 50% | 7.59 | 0.5 | 45.2 |

### Por noches en cartera

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| 3 | 1 | 0% | -2.19 | -1 | 70.8 |
| 1 | 4 | 75% | 8.88 | 1.02 | 20.6 |

### Pistas

- Rupturas que nunca fueron a favor (máx. < 0,25R) y acabaron en pérdida: 1
- Operaciones que llegaron a +1R y acabaron sin ganar: 0
- Señales frenadas por filtro: FILTRO_MERCADO 12, FILTRO_TENDENCIA 4, SIN_SALDO 12, CUPO_LLENO 42, ATR_BAJO 1

### Últimas 10 ventas

| Venta (España) | Empresa | Resultado € | R | Horas | Motivo | Diagnóstico |
|---|---|---|---|---|---|---|
| 2026-12-21 15:46 | WMT | -2.19 | -1 | 70.75 | STOP_LOSS | Nunca fue a favor: la ruptura falló desde el principio (¿entrada tardía o falsa ruptura?) · Se compró con contexto de noticias negativo (-0.05) · Se mantuvo 3 noche(s) |
| 2026-12-18 20:46 | GOOGL | 2.5 | 0.6 | 23.45 | MAX_BARS_HOLD (7 velas) | Se agotó el tiempo máximo de permanencia · Se mantuvo 1 noche(s) |
| 2026-12-18 17:01 | NFLX | 9.78 | 2.01 | 19.7 | TAKE_PROFIT | Alcanzó el objetivo · Se mantuvo 1 noche(s) |
| 2026-12-18 17:01 | XOM | 2.87 | 1.99 | 19.45 | TAKE_PROFIT | Alcanzó el objetivo · Se mantuvo 1 noche(s) |
| 2026-12-15 17:29 | NFLX | -6.27 | -0.5 | 19.63 | SEÑAL_BAJISTA | Ruptura bajista con la posición en pérdida: se vendió antes de tocar el stop · Se mantuvo 1 noche(s) |
