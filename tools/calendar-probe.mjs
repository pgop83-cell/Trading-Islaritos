// Prueba manual de las fuentes nuevas (calendario y Benzinga). No toca el estado.
import { refreshCalendar, macroBlock, earningsInfo } from '../worker/calendar.js';
import { evaluateMarketContext } from '../worker/context.js';
const syms = ['AAPL', 'MSFT', 'NVDA', 'ORCL', 'AVGO', 'COST', 'NKE', 'MU', 'FDX'];
const cal = await refreshCalendar(null, syms, new Date());
console.log('sources', cal.sources, 'failed', cal.sourcesFailed);
console.log('macro', cal.macro.length, JSON.stringify(cal.macro.slice(0, 6), null, 1));
console.log('macroBlock now', macroBlock(cal));
for (const s of syms) console.log(s, JSON.stringify(earningsInfo(cal, s)));
for (const s of ['AAPL', 'NVDA']) {
  const ctx = await evaluateMarketContext(s, null, 0, {});
  console.log(s, ctx.sources, ctx.sourcesFailed, ctx.summary);
  console.log(ctx.evidence.filter((e) => e.source === 'Benzinga').slice(0, 3).map((e) => e.title));
}
