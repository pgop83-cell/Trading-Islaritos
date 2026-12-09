# IslaritosFinantials v1.5.3 — Listo para Sesión EE.UU. (US_NYSE) y Alpaca Paper Trading

Cambios incluidos:
1. **Mercado configurado por defecto en EE.UU. (`US_NYSE`):** lista de 12 grandes valores (`AAPL, MSFT, NVDA, AMZN, GOOGL, META, TSLA, JPM, V, XOM, SPY, QQQ`) con horario de sesión 09:30–16:00 ET (**15:30–22:00 hora española**).
2. **Protección de horario y tope real de cartera:** solo abre posiciones durante sesión abierta de EE.UU., cierra antes del fin de sesión (`INTRADAY_CLOSE` si no tocó TP/SL antes) y nunca supera tu saldo disponible (`equity`).
3. **Conector opcional con Alpaca Paper Trading:** si añades `ALPACA_API_KEY` y `ALPACA_API_SECRET` en GitHub Secrets, envía automáticamente cada orden Bracket (entrada + Stop Loss + Take Profit) a `https://paper-api.alpaca.markets`.
