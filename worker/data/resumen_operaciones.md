# Resumen de operaciones

Actualizado: 2026-12-23 15:35 (hora de España). Se rehace solo en cada venta a partir de `diario_operaciones.jsonl`.

- Operaciones cerradas: **9** (6 ganadoras, 3 perdedoras, 67% de aciertos)
- Resultado total: **11.81 €** · ganancia media 3.65 € · pérdida media -3.36 €
- R medio por operación: 0.52 (1R = lo que se arriesgaba hasta el stop inicial)
- Tiempo medio en cartera: 40.6 h
- Señales de compra frenadas por los filtros: 79

### Por motivo de venta

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| SEÑAL_BAJISTA | 1 | 0% | -6.27 | -0.5 | 19.6 |
| STOP_LOSS | 1 | 0% | -2.19 | -1 | 70.8 |
| REINICIO | 2 | 50% | -1.57 | -0.27 | 23 |
| TRAILING_STOP | 1 | 100% | 0.71 | 0.14 | 71 |
| MAX_BARS_HOLD | 2 | 100% | 8.48 | 1.29 | 59.5 |
| TAKE_PROFIT | 2 | 100% | 12.65 | 2 | 19.6 |

### Por empresa

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| WMT | 1 | 0% | -2.19 | -1 | 70.8 |
| NVDA | 1 | 100% | 0.71 | 0.14 | 71 |
| GOOGL | 1 | 100% | 2.5 | 0.6 | 23.4 |
| NFLX | 3 | 67% | 3.55 | 0.51 | 20.8 |
| XOM | 3 | 67% | 7.24 | 1.14 | 46 |

### Por hora de compra (minutos desde la apertura)

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| — | 1 | 0% | -6.27 | -0.5 | 19.6 |
| 60 a 180 | 4 | 50% | 2.22 | 0.11 | 53.1 |
| ≥ 330 | 4 | 100% | 15.86 | 1.18 | 33.4 |

### Por sesgo de noticias al comprar

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| 0 a 0.35 | 3 | 67% | -0.86 | -0.13 | 39 |
| -0.35 a 0 | 5 | 60% | 2.89 | 0.62 | 45.8 |
| < -0.35 | 1 | 100% | 9.78 | 2.01 | 19.7 |

### Por distancia sobre la EMA21 al comprar (%)

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| — | 1 | 0% | -6.27 | -0.5 | 19.6 |
| 2 a 3 | 1 | 100% | 0.04 | 0.01 | 23 |
| < 1 | 2 | 50% | 0.68 | 0.49 | 45.1 |
| ≥ 3 | 3 | 67% | 1.6 | 0.06 | 39.1 |
| 1 a 2 | 2 | 100% | 15.76 | 2 | 57.6 |

### Por puntuación de la señal

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| 1 a 1.5 | 1 | 0% | -6.27 | -0.5 | 19.6 |
| 1.5 a 2.5 | 2 | 100% | 5.37 | 1.29 | 21.4 |
| ≥ 2.5 | 6 | 67% | 12.71 | 0.43 | 50.5 |

### Por noches en cartera

| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |
|---|---|---|---|---|---|
| 3 | 2 | 50% | -1.48 | -0.43 | 70.9 |
| 4 | 1 | 100% | 5.98 | 1.99 | 95.5 |
| 1 | 6 | 67% | 7.31 | 0.59 | 21.4 |

### Pistas

- Rupturas que nunca fueron a favor (máx. < 0,25R) y acabaron en pérdida: 2
- Operaciones que llegaron a +1R y acabaron sin ganar: 0
- Señales frenadas por filtro: FILTRO_MERCADO 12, FILTRO_TENDENCIA 5, SIN_SALDO 16, CUPO_LLENO 42, ATR_BAJO 4

### Últimas 10 ventas

| Venta (España) | Empresa | Resultado € | R | Horas | Motivo | Diagnóstico |
|---|---|---|---|---|---|---|
| 2026-12-23 15:31 | XOM | -1.61 | -0.55 | 22.99 | REINICIO | Vendida para reiniciar la cartera, no por una señal · Entrada muy estirada: 3.4% sobre la EMA21 · Se mantuvo 1 noche(s) |
| 2026-12-23 15:31 | NFLX | 0.04 | 0.01 | 22.99 | REINICIO | Vendida para reiniciar la cartera, no por una señal · Se mantuvo 1 noche(s) |
| 2026-12-22 16:31 | XOM | 5.98 | 1.99 | 95.5 | MAX_BARS_HOLD (14 velas) | Se agotó el tiempo máximo de permanencia · Se mantuvo 4 noche(s) |
| 2026-12-21 20:31 | NVDA | 0.71 | 0.14 | 71 | TRAILING_STOP | Salida por stop de seguimiento tras ir a favor · Se mantuvo 3 noche(s) |
| 2026-12-21 15:46 | WMT | -2.19 | -1 | 70.75 | STOP_LOSS | Nunca fue a favor: la ruptura falló desde el principio (¿entrada tardía o falsa ruptura?) · Se compró con contexto de noticias negativo (-0.05) · Se mantuvo 3 noche(s) |
| 2026-12-18 20:46 | GOOGL | 2.5 | 0.6 | 23.45 | MAX_BARS_HOLD (7 velas) | Se agotó el tiempo máximo de permanencia · Se mantuvo 1 noche(s) |
| 2026-12-18 17:01 | NFLX | 9.78 | 2.01 | 19.7 | TAKE_PROFIT | Alcanzó el objetivo · Se mantuvo 1 noche(s) |
| 2026-12-18 17:01 | XOM | 2.87 | 1.99 | 19.45 | TAKE_PROFIT | Alcanzó el objetivo · Se mantuvo 1 noche(s) |
| 2026-12-15 17:29 | NFLX | -6.27 | -0.5 | 19.63 | SEÑAL_BAJISTA | Ruptura bajista con la posición en pérdida: se vendió antes de tocar el stop · Se mantuvo 1 noche(s) |
