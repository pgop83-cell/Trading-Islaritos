# IslaritosFinantials v1.9.1 — Desglose Completo en Posiciones Abiertas (Base 100%, Perspectiva en Euros y Motivo de Entrada)

## Novedades de la versión v1.9.1 (Solo Código — Persistencia Intacta)

Siguiendo la regla de persistencia blindada desde v1.8.0, este ZIP **no incluye `worker/data/`**, por lo que tus posiciones actuales (como `GOOGL`), tu histórico por empresa (`company_history.json`) y el libro mayor (`user_ledger.json`) permanecen intactos al subir los archivos.

### Qué se añade en la tabla *Posiciones Abiertas Actualmente*:
1. **Precio Compra / Entrada:** Muestra el precio unitario de compra/entrada y el importe total comprometido en la posición.
2. **Estado Actual con Porcentaje Base 100%:** Indica la cotización vigente, la ganancia o pérdida latente en euros y el índice porcentual sobre base `100%` (por encima de `100.00%` si va en positivo, por debajo de `100.00%` si va en negativo).
3. **Perspectiva de Ganancia / Pérdida en Euros y Base 100%:** Calcula automáticamente cuántos euros ganarías al alcanzar el *Take Profit* (`+XX.XX €` y su porcentaje `>100%`) y cuántos euros perderías si toca el *Stop Loss* (`-XX.XX €` y su porcentaje `<100%`).
4. **Motivo Descriptivo de la Operación:** Guarda en `worker/run.js` y muestra en la tabla la explicación técnica exacta del porqué se abrió la orden (con respaldo automático desde el escaneo/logs para posiciones que ya estaban abiertas antes de actualizar).
