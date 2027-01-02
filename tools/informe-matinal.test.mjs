import test from 'node:test';
import assert from 'node:assert/strict';
import { resumen, esDeHoy } from './informe-matinal.mjs';

const ahora = new Date('2027-01-02T05:00:00Z');
const m = (net) => ({ net, trades: 29, maxDD: 8.3 });
const base = (aj) => ({ generadoEn: '2027-01-02T03:33:54Z', actual: { todo: m(145.66) }, ajusteAutomatico: { aplicado: false, marchaAtras: null, cambios: [], actual: { validacion: m(8.2) }, nueva: null, ...aj } });

test('sin cambios y sin operaciones', () => {
  const t = resumen(base(), [], ahora);
  assert.match(t, /no se ha cambiado ninguna regla/); assert.match(t, /\+8,20 €/); assert.match(t, /- Ninguna/);
});
test('con cambios', () => {
  const t = resumen(base({ aplicado: true, cambios: [{ regla: 'maxPositionCashPct', de: 0.25, a: 0.6 }], nueva: { validacion: m(16) } }), [], ahora);
  assert.match(t, /25% → 60%/); assert.match(t, /de \+8,20 € a \+16,00 €/); assert.match(t, /reglas anteriores/);
});
test('marcha atrás', () => assert.match(resumen(base({ marchaAtras: 'va mal.' }), [], ahora), /MARCHA ATRÁS/));
test('solo cuenta las operaciones de ayer, hora de Madrid', () => {
  const t = resumen(base(), [
    { tipo: 'VENTA', ts: '2026-12-31T23:30:00Z', symbol: 'AYER', pnl: -1.69, exitReason: 'STOP_LOSS' },
    { tipo: 'VENTA', ts: '2026-12-31T22:30:00Z', symbol: 'ANTES', pnl: 5 }], ahora);
  assert.match(t, /AYER: -1,69 €/); assert.doesNotMatch(t, /ANTES/); assert.match(t, /\+3,31 € en 2 ventas, 1 ganadas/);
});
test('estudio atrasado', () => {
  const j = { ...base(), generadoEn: '2027-01-01T03:00:00Z' };
  assert.equal(esDeHoy(j, ahora), false); assert.match(resumen(j, [], ahora), /OJO: el último estudio es del 2027-01-01/);
  assert.equal(esDeHoy({ generadoEn: '2027-01-01T23:20:00Z' }, ahora), true);
});
