// Explicación en lenguaje sencillo de cada compra y venta, para quien no sabe de finanzas.
// Con GEMINI_API_KEY la redacta Gemini a partir de los datos reales; si no hay clave o falla, se usa un texto local.

const eur = (v) => `${Number(v).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const num = (v, d = 2) => Number(v).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });

export function humanDuration(hours, nights = 0) {
  const h = Number(hours) || 0;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} minutos`;
  if (h < 24) return `${Math.round(h)} hora${Math.round(h) === 1 ? '' : 's'}${nights ? ' (pasando la noche)' : ''}`;
  const days = Math.max(1, Math.round(h / 24));
  return `${days} día${days === 1 ? '' : 's'} (${Math.round(h)} horas)`;
}

// Motivo de venta del worker -> frase para cualquiera.
export function plainExitReason(reason) {
  const r = String(reason || '');
  if (r.startsWith('STOP_LOSS') && /hueco/.test(r)) return 'La acción empezó la sesión ya por debajo del precio mínimo que habíamos fijado para protegernos, así que se vendió al primer precio disponible para no arriesgar más.';
  if (r.startsWith('STOP_LOSS')) return 'El precio bajó hasta el límite de pérdida que fijamos al comprar y se vendió automáticamente, para que la pérdida no fuera mayor.';
  if (r.startsWith('BREAK_EVEN')) return 'Llegó a subir lo bastante como para subir el límite de venta hasta el precio de compra; después volvió a bajar y se vendió más o menos sin ganar ni perder.';
  if (r.startsWith('TRAILING_STOP')) return 'Había subido y el límite de venta la iba siguiendo por detrás para asegurar lo ganado; cuando el precio retrocedió, se vendió guardando parte de la subida.';
  if (r.startsWith('TAKE_PROFIT')) return 'Alcanzó el precio objetivo de ganancia que se había marcado al comprar.';
  if (r.startsWith('MAX_BARS_HOLD')) return 'Pasó el tiempo máximo que mantenemos una acción esperando que suba, y como no despegaba se vendió para usar el dinero en otra oportunidad.';
  if (r.startsWith('SEÑAL_BAJISTA')) return 'El precio cayó por debajo de sus mínimos de las últimas horas, una señal de que la subida se había agotado, y se vendió antes de que bajara más.';
  if (r.startsWith('REINICIO')) return 'Se vendió porque se ha reiniciado la cartera para empezar de cero con otro capital, no porque la acción fuera mal.';
  return `Se vendió por: ${r}.`;
}

function newsPhrase(bias) {
  if (bias === null || bias === undefined) return '';
  if (bias >= 0.35) return 'Las noticias recientes sobre la empresa eran claramente positivas.';
  if (bias > 0.05) return 'Las noticias recientes sobre la empresa eran algo positivas.';
  if (bias <= -0.35) return 'Las noticias recientes eran negativas, pero la subida del precio pesó más.';
  if (bias < -0.05) return 'Las noticias recientes eran algo negativas, pero la subida del precio pesó más.';
  return 'Las noticias recientes no apuntaban claramente en ninguna dirección.';
}

export function localBuyText(ev) {
  const c = ev.entryContext || {};
  const parts = [];
  parts.push(`Se han comprado ${ev.qty} acciones de ${ev.name} (${ev.symbol}) a ${eur(ev.price)} cada una, en total ${eur(ev.notional)}.`);
  parts.push(`¿Por qué? Su precio ha superado los máximos de las últimas ${c.parametros?.breakoutBars ?? 2} horas con una subida clara, algo que a menudo indica que puede seguir subiendo.`);
  const extra = [];
  if (c.sobreEma21Pct !== null && c.sobreEma21Pct !== undefined) extra.push('la acción venía de una tendencia al alza');
  if (c.spySobreEma21Pct !== null && c.spySobreEma21Pct !== undefined && c.spySobreEma21Pct > 0) extra.push('la bolsa estadounidense en general también iba hacia arriba');
  if (extra.length) parts.push(`Además, ${extra.join(' y ')}.`);
  const news = newsPhrase(c.sesgoContexto);
  if (news) parts.push(news);
  const stopPct = ev.price ? ((ev.price - ev.stop) / ev.price) * 100 : 0;
  const tpPct = ev.price ? ((ev.target - ev.price) / ev.price) * 100 : 0;
  parts.push(`Para protegernos, si baja a ${eur(ev.stop)} (un ${num(stopPct, 1)} % menos) se venderá sola y la pérdida se quedaría en unos ${eur(ev.risk)}. Si todo va bien, la idea es vender hacia ${eur(ev.target)} (un ${num(tpPct, 1)} % más).`);
  return parts.join(' ');
}

export function localSellText(ev) {
  const parts = [];
  const won = Number(ev.pnl) >= 0;
  parts.push(`Se han vendido ${ev.qty} acciones de ${ev.name} (${ev.symbol}) a ${eur(ev.exitPrice)}. Se habían comprado a ${eur(ev.entryPrice)} y las hemos tenido ${humanDuration(ev.hours, ev.nights)}.`);
  parts.push(`¿Por qué se ha vendido? ${plainExitReason(ev.exitReason)}`);
  parts.push(won
    ? `Resultado: hemos ganado ${eur(ev.pnl)} (un ${num(ev.pnlPct)} % sobre lo invertido).`
    : `Resultado: hemos perdido ${eur(Math.abs(ev.pnl))} (un ${num(Math.abs(ev.pnlPct))} % de lo invertido).`);
  if (ev.whyBought) parts.push(`Se había comprado porque su precio rompió hacia arriba los máximos recientes.`);
  return parts.join(' ');
}

export function buildPrompt(ev) {
  const base = `Eres el asistente de una aplicación de inversión personal automática. Explica en español a una persona SIN conocimientos de finanzas, de forma cercana y clara, en 3 a 5 frases cortas, lo que acaba de pasar. No uses jerga ni siglas (nada de ATR, EMA, R, stop-loss, break-even, trailing, ruptura de velas, score, nocional): dilo con palabras normales. Usa euros con dos decimales. No des consejos de inversión ni inventes datos que no estén abajo.`;
  if (ev.tipo === 'COMPRA') {
    const c = ev.entryContext || {};
    return `${base}

Qué hay que contar: qué se ha comprado, por qué se ha comprado, cuánto dinero se ha puesto y cómo nos protegemos si sale mal.

Datos reales de la COMPRA:
- Empresa: ${ev.name} (${ev.symbol})
- Acciones: ${ev.qty} a ${ev.price} € cada una (total ${ev.notional} €)
- Motivo técnico (tradúcelo a lenguaje normal): ${c.motivoSeñal || ev.reason}. El precio ha superado sus máximos de las últimas ${c.parametros?.breakoutBars ?? 2} horas con una vela de subida.
- Tendencia de la acción: ${c.sobreEma21Pct ?? '?'} % por encima de su precio medio reciente
- Bolsa en general (S&P 500): ${c.spySobreEma21Pct ?? '?'} % respecto a su precio medio reciente
- Tono de las noticias de la empresa (de -1,5 muy negativo a +1,5 muy positivo): ${c.sesgoContexto ?? '?'} (${c.etiquetaContexto || 's/d'}). Resumen: ${c.resumenContexto || 's/d'}
- Hora en Nueva York: ${c.horaMercadoET || '?'}
- Venta automática de protección si baja a ${ev.stop} € (pérdida máxima aproximada ${ev.risk} €)
- Precio objetivo para vender con ganancia: ${ev.target} €`;
  }
  return `${base}

Qué hay que contar: qué se ha vendido, por qué se ha vendido, cuánto tiempo la hemos tenido, cuánto se ha ganado o perdido y, si se perdió, qué ha fallado en palabras sencillas.

Datos reales de la VENTA:
- Empresa: ${ev.name} (${ev.symbol})
- Acciones: ${ev.qty}. Compradas a ${ev.entryPrice} €, vendidas a ${ev.exitPrice} €
- Tiempo en cartera: ${humanDuration(ev.hours, ev.nights)}${ev.nights ? `; pasó ${ev.nights} noche(s) con el mercado cerrado` : ''}
- Resultado: ${ev.pnl >= 0 ? 'ganancia' : 'pérdida'} de ${Math.abs(ev.pnl)} € (${ev.pnlPct} %)
- Motivo de la venta, ya explicado de forma sencilla: ${plainExitReason(ev.exitReason)}
- Por qué se compró en su día: ${ev.whyBought || 's/d'}
- Lo máximo que llegó a subir mientras la tuvimos: ${ev.maxFavorPct ?? '?'} %. Lo máximo que llegó a bajar: ${ev.maxContraPct ?? '?'} %
- Notas internas (tradúcelas, sin jerga): ${ev.diagnostico || 'ninguna'}`;
}

// Llamada a Gemini. Los modelos "flash" piensan antes de responder y ese pensamiento gasta maxOutputTokens:
// se desactiva para que la respuesta no salga cortada o vacía.
export async function callGemini(prompt, { maxOutputTokens = 400, temperature = 0.4 } = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const generationConfig = { temperature, maxOutputTokens };
  if (/flash/.test(model)) generationConfig.thinkingConfig = { thinkingBudget: 0 };
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig })
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data = await res.json();
  const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
  return text ? { text, source: model } : null;
}

export async function explainTradeEvent(ev, warn = () => {}) {
  const local = ev.tipo === 'COMPRA' ? localBuyText(ev) : localSellText(ev);
  let text = local;
  let source = 'resumen-local';
  try {
    const g = await callGemini(buildPrompt(ev));
    if (g) { text = g.text; source = g.source; }
  } catch (err) {
    warn(`[GEMINI_TRADE_WARN] ${ev.symbol}: ${err.message}`);
    source = 'resumen-local (fallback)';
  }
  const title = ev.tipo === 'COMPRA'
    ? `Compra de ${ev.symbol} · ${ev.qty} acc. a ${eur(ev.price)}`
    : `Venta de ${ev.symbol} · ${Number(ev.pnl) >= 0 ? 'ganancia' : 'pérdida'} de ${eur(Math.abs(ev.pnl))} (${num(ev.pnlPct)} %)`;
  return {
    id: `${ev.tradeId}-${ev.tipo}`,
    tradeId: ev.tradeId,
    tipo: ev.tipo,
    symbol: ev.symbol,
    ts: ev.ts,
    title,
    text,
    source,
    pnl: ev.tipo === 'VENTA' ? ev.pnl : null
  };
}
