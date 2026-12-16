// Contexto de prensa, insiders y analistas para cada empresa.
// Fuentes (todas opcionales; si una falla, las demás siguen sumando):
//   1. Yahoo Finance: titulares recientes (sin clave)
//   2. Google News RSS: titulares de prensa económica general (sin clave)
//   3. SEC EDGAR: formularios 4 de insiders, con compras (P) y ventas (S) leídas del XML oficial (sin clave)
//   4. Finnhub (con FINNHUB_API_KEY): noticias de la empresa, insiders y recomendaciones de analistas
//   5. Benzinga: noticias por empresa (también las de compras/ventas de directivos y cambios de analistas).
//      Con ALPACA_API_KEY/SECRET se usa el feed oficial de Benzinga que da gratis Alpaca; sin claves, Google News filtrado a benzinga.com

const UA_BROWSER = 'Mozilla/5.0 (compatible; IslaritosFinantials/1.0)';
// La SEC exige un User-Agent con un nombre de contacto. Se puede personalizar con el secret/variable SEC_USER_AGENT.
const SEC_UA = process.env.SEC_USER_AGENT || 'IslaritosFinantials research-bot contact@islaritosfinantials.local';

const ETF_SYMBOLS = new Set(['SPY', 'QQQ', 'DIA', 'IWM', 'VOO', 'VTI']);

// Palabras completas (regex con límites de palabra): evita falsos positivos como "miss" dentro de "mission".
const BULLISH_PATTERNS = [
  [/\bupgrade[sd]?\b/, 'mejora de recomendación'],
  [/\boutperform\b/, 'outperform'],
  [/\bbeats?\b.*\b(estimates?|expectations|forecasts?)\b|\btops? (estimates?|expectations)\b/, 'supera previsiones'],
  [/\b(raises?|lifts?|boosts?|hikes?)\b.*\b(guidance|forecast|outlook|dividend)\b/, 'eleva previsiones/dividendo'],
  [/\brecord (revenue|profit|sales|quarter|earnings)\b/, 'cifras récord'],
  [/\b(wins?|awarded|secures?)\b.*\bcontract\b/, 'contrato ganado'],
  [/\bbuybacks?\b|\bshare repurchase\b/, 'recompra de acciones'],
  [/\bpartnership\b|\bteams up\b|\bdeal with\b/, 'acuerdo/alianza'],
  [/\b(surges?|soars?|jumps?|rall(y|ies)|climbs?)\b/, 'fuerte subida'],
  [/\bstrong demand\b/, 'demanda fuerte'],
  [/\b(price target|pt)\b.*\b(raised|raises|boost|lifted|hike)\b|\braises?\b.*\bprice target\b/, 'sube precio objetivo'],
  [/\b(fda|regulatory) approval\b|\bapproved\b/, 'aprobación regulatoria'],
  [/\binsider buy(ing|s)?\b/, 'compra de insiders'],
  // Titulares tipo Benzinga: "CEO Buys $2M Of Stock", "Director Acquires 10,000 Shares"
  [/\b(ceo|cfo|coo|chairman|chair|director|president|officer|insider|evp|svp)\b.*\b(buys|bought|acquires|acquired|purchases|purchased)\b/, 'compra de directivos (Benzinga)']
];
const BEARISH_PATTERNS = [
  [/\bdowngrade[sd]?\b/, 'rebaja de recomendación'],
  [/\bunderperform\b/, 'underperform'],
  [/\bmiss(es|ed)?\b.*\b(estimates?|expectations|forecasts?)\b|\bfalls? short\b/, 'no alcanza previsiones'],
  [/\b(cuts?|lowers?|slashes?|trims?)\b.*\b(guidance|forecast|outlook|dividend)\b/, 'recorta previsiones/dividendo'],
  [/\binvestigation\b|\bprobe\b|\bsubpoena\b/, 'investigación'],
  [/\bantitrust\b/, 'antimonopolio'],
  [/\blawsuits?\b|\bsued\b|\bclass action\b/, 'demanda judicial'],
  [/\brecalls?\b/, 'retirada de producto'],
  [/\bdelay(s|ed)?\b/, 'retraso'],
  [/\b(slumps?|plunges?|tumbles?|sinks?|slides?|drops?|sell-?off)\b/, 'fuerte caída'],
  [/\blayoffs?\b|\bjob cuts\b/, 'despidos'],
  [/\bwarns?\b|\bwarning\b|\bprofit warning\b/, 'advertencia'],
  [/\b(price target|pt)\b.*\b(cut|lowered|lowers|slashed)\b|\b(cuts?|lowers?)\b.*\bprice target\b/, 'baja precio objetivo'],
  [/\bfined?\b|\bpenalty\b/, 'multa'],
  [/\bbankruptcy\b|\bdefault\b/, 'quiebra/impago'],
  [/\bshort seller\b|\bshort report\b/, 'informe bajista'],
  [/\binsider sell(ing|s)?\b/, 'venta de insiders']
  // Las ventas de directivos sueltas no restan: casi siempre son planes programados (10b5-1); las cuenta la SEC.
];

const WEIGHTS = {
  newsBull: 0.15,
  newsBear: -0.2,
  newsCap: 0.6, // máximo que puede aportar la prensa en total (±)
  insiderClusterBuy: 0.6,
  insiderBuy: 0.35,
  insiderClusterSell: -0.4,
  analystShift: 0.2
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchOnce(url, opts, ms) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

// Un reintento si la fuente responde "demasiadas peticiones" (429) o error temporal (5xx).
async function fetchWithTimeout(url, opts = {}, ms = 8000) {
  const res = await fetchOnce(url, opts, ms);
  if (res.status === 429 || res.status >= 500) {
    await sleep(2500);
    return fetchOnce(url, opts, ms);
  }
  return res;
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .trim();
}

export function classifyHeadline(title) {
  const lower = String(title || '').toLowerCase();
  const bull = BULLISH_PATTERNS.find(([re]) => re.test(lower));
  const bear = BEARISH_PATTERNS.find(([re]) => re.test(lower));
  if (bull && !bear) return { dir: 1, why: bull[1] };
  if (bear && !bull) return { dir: -1, why: bear[1] };
  return null; // neutro o contradictorio
}

// ---------- 1. Yahoo Finance ----------
async function newsFromYahoo(symbol) {
  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(symbol)}&newsCount=10&quotesCount=0`;
  const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA_BROWSER } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return (Array.isArray(data.news) ? data.news : []).map((n) => ({
    title: String(n.title || '').trim(),
    url: n.link || n.url || '',
    source: n.publisher || 'Yahoo Finance',
    publishedAt: n.providerPublishTime ? new Date(n.providerPublishTime * 1000).toISOString() : null
  }));
}

// ---------- 2. Google News RSS ----------
async function newsFromGoogle(symbol, companyName) {
  const q = companyName && companyName !== symbol ? `"${companyName}" OR ${symbol} stock` : `${symbol} stock`;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:7d')}&hl=en-US&gl=US&ceid=US:en`;
  const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA_BROWSER } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = m[1];
    const get = (tag) => decodeEntities((block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)) || [])[1]);
    let title = get('title');
    const source = get('source') || 'Google News';
    // Google añade " - Medio" al final del titular
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
    const pub = get('pubDate');
    items.push({ title, url: get('link'), source, publishedAt: pub ? new Date(pub).toISOString() : null });
    if (items.length >= 15) break;
  }
  return items;
}

// ---------- 5. Benzinga ----------
async function newsFromBenzingaAlpaca(symbol, nowMs) {
  const start = new Date(nowMs - 7 * 86400000).toISOString();
  const url = `https://data.alpaca.markets/v1beta1/news?symbols=${encodeURIComponent(symbol)}&start=${encodeURIComponent(start)}&limit=30&sort=desc`;
  const res = await fetchWithTimeout(url, {
    headers: { 'APCA-API-KEY-ID': process.env.ALPACA_API_KEY, 'APCA-API-SECRET-KEY': process.env.ALPACA_API_SECRET }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return (Array.isArray(data.news) ? data.news : []).map((n) => ({
    title: String(n.headline || '').trim(),
    url: n.url || '',
    source: 'Benzinga',
    publishedAt: n.created_at || n.updated_at || null
  }));
}

async function newsFromBenzingaGoogle(symbol) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${symbol} site:benzinga.com when:7d`)}&hl=en-US&gl=US&ceid=US:en`;
  const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA_BROWSER } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = m[1];
    const get = (tag) => decodeEntities((block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)) || [])[1]);
    let title = get('title').replace(/ - Benzinga$/i, '');
    const pub = get('pubDate');
    items.push({ title, url: get('link'), source: 'Benzinga', publishedAt: pub ? new Date(pub).toISOString() : null });
    if (items.length >= 15) break;
  }
  return items;
}

// ---------- 3. SEC EDGAR (formulario 4) ----------
let secTickerMap = null;
async function getCik(symbol) {
  if (!secTickerMap) {
    const res = await fetchWithTimeout('https://www.sec.gov/files/company_tickers.json', { headers: { 'User-Agent': SEC_UA } });
    if (!res.ok) throw new Error(`SEC tickers HTTP ${res.status}`);
    const json = await res.json();
    secTickerMap = {};
    for (const row of Object.values(json)) secTickerMap[String(row.ticker).toUpperCase()] = String(row.cik_str).padStart(10, '0');
  }
  return secTickerMap[symbol.toUpperCase()] || null;
}

export function parseForm4(xml) {
  const owner = decodeEntities((xml.match(/<rptOwnerName>([\s\S]*?)<\/rptOwnerName>/) || [])[1]) || 'Insider';
  const title = decodeEntities((xml.match(/<officerTitle>([\s\S]*?)<\/officerTitle>/) || [])[1]);
  const isDirector = /<isDirector>\s*(1|true)\s*<\/isDirector>/i.test(xml);
  // Casilla del formulario 4 que indica operación bajo un plan 10b5-1 (programada de antemano)
  const planned = /<aff10b5One>\s*(1|true)\s*<\/aff10b5One>/i.test(xml);
  const txs = [];
  for (const m of xml.matchAll(/<nonDerivativeTransaction>([\s\S]*?)<\/nonDerivativeTransaction>/g)) {
    const b = m[1];
    const code = (b.match(/<transactionCode>\s*([A-Z])\s*<\/transactionCode>/) || [])[1];
    const shares = Number((b.match(/<transactionShares>\s*<value>\s*([\d.]+)/) || [])[1] || 0);
    const price = Number((b.match(/<transactionPricePerShare>\s*<value>\s*([\d.]+)/) || [])[1] || 0);
    if (code) txs.push({ code, shares, price, value: shares * price });
  }
  return { owner, role: title || (isDirector ? 'Director' : ''), planned, txs };
}

async function insidersFromSec(symbol, nowMs) {
  const cik = await getCik(symbol);
  if (!cik) return null;
  const res = await fetchWithTimeout(`https://data.sec.gov/submissions/CIK${cik}.json`, { headers: { 'User-Agent': SEC_UA } });
  if (!res.ok) throw new Error(`SEC submissions HTTP ${res.status}`);
  const sub = await res.json();
  const r = sub?.filings?.recent || {};
  const since = new Date(nowMs - 30 * 86400000).toISOString().slice(0, 10);
  const filings = [];
  for (let i = 0; i < (r.form || []).length && filings.length < 12; i++) {
    if (r.form[i] !== '4' || r.filingDate[i] < since) continue;
    filings.push({ acc: r.accessionNumber[i], doc: r.primaryDocument[i], date: r.filingDate[i] });
  }

  const buyers = new Map();
  const sellers = new Map();
  let plannedSales = 0;
  for (const f of filings) {
    // primaryDocument suele ser "xslF345X05/archivo.xml" (versión HTML); el XML original es "archivo.xml"
    const file = String(f.doc).split('/').pop();
    const url = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${f.acc.replace(/-/g, '')}/${file}`;
    try {
      const x = await fetchWithTimeout(url, { headers: { 'User-Agent': SEC_UA } });
      if (!x.ok) continue;
      const parsed = parseForm4(await x.text());
      const link = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${f.acc.replace(/-/g, '')}/${f.acc}-index.htm`;
      for (const t of parsed.txs) {
        // P = compra en mercado abierto (señal fuerte). S = venta (a menudo planificada, señal débil).
        // Las ventas de un plan 10b5-1 se programan con meses de antelación: no son señal.
        if (t.code === 'S' && parsed.planned) { plannedSales++; continue; }
        const target = t.code === 'P' ? buyers : t.code === 'S' ? sellers : null;
        if (!target) continue;
        const prev = target.get(parsed.owner) || { name: parsed.owner, role: parsed.role, value: 0, date: f.date, url: link };
        prev.value += t.value;
        target.set(parsed.owner, prev);
      }
    } catch { /* un formulario ilegible no invalida el resto */ }
    await sleep(150); // límite de la SEC: 10 peticiones/segundo
  }
  return { source: 'SEC EDGAR (Form 4)', filings: filings.length, plannedSales, buyers: [...buyers.values()], sellers: [...sellers.values()] };
}

// ---------- 4. Finnhub ----------
async function finnhub(path, key) {
  const res = await fetchWithTimeout(`https://finnhub.io/api/v1/${path}&token=${encodeURIComponent(key)}`);
  if (!res.ok) throw new Error(`Finnhub HTTP ${res.status}`);
  return res.json();
}

async function insidersFromFinnhub(symbol, key, nowMs) {
  const from = new Date(nowMs - 30 * 86400000).toISOString().slice(0, 10);
  const json = await finnhub(`stock/insider-transactions?symbol=${encodeURIComponent(symbol)}&from=${from}`, key);
  const txs = Array.isArray(json.data) ? json.data : [];
  const agg = (code) => {
    const m = new Map();
    for (const t of txs.filter((x) => x.transactionCode === code && x.name)) {
      const prev = m.get(t.name) || { name: t.name, role: '', value: 0, date: t.transactionDate, url: 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&type=4&CIK=' + encodeURIComponent(symbol) };
      prev.value += Math.abs(Number(t.change || 0)) * Number(t.transactionPrice || 0);
      m.set(t.name, prev);
    }
    return [...m.values()];
  };
  return { source: 'Finnhub (Form 4)', filings: txs.length, buyers: agg('P'), sellers: agg('S') };
}

async function newsFromFinnhub(symbol, key, nowMs) {
  const from = new Date(nowMs - 7 * 86400000).toISOString().slice(0, 10);
  const to = new Date(nowMs).toISOString().slice(0, 10);
  const json = await finnhub(`company-news?symbol=${encodeURIComponent(symbol)}&from=${from}&to=${to}`, key);
  return (Array.isArray(json) ? json : []).slice(0, 15).map((n) => ({
    title: n.headline || '',
    url: n.url || '',
    source: n.source || 'Finnhub',
    publishedAt: n.datetime ? new Date(n.datetime * 1000).toISOString() : null
  }));
}

async function recommendationTrend(symbol, key) {
  const json = await finnhub(`stock/recommendation?symbol=${encodeURIComponent(symbol)}`, key);
  const rows = Array.isArray(json) ? json : [];
  if (rows.length < 2) return null;
  const share = (r) => {
    const total = (r.strongBuy || 0) + (r.buy || 0) + (r.hold || 0) + (r.sell || 0) + (r.strongSell || 0);
    return total ? ((r.strongBuy || 0) + (r.buy || 0)) / total : 0;
  };
  const [latest, prev] = rows; // Finnhub los devuelve del más reciente al más antiguo
  return { latest, prev, latestShare: share(latest), prevShare: share(prev) };
}

// ---------- Combinación ----------
export async function evaluateMarketContext(symbol, previousContext, cacheTtlMs, { companyName } = {}) {
  const nowMs = Date.now();
  if (previousContext?.updatedAt && nowMs - new Date(previousContext.updatedAt).getTime() < cacheTtlMs && previousContext.schema === 4) {
    return previousContext;
  }

  const finnhubKey = process.env.FINNHUB_API_KEY;
  const sourcesOk = [];
  const sourcesFailed = [];
  const run = async (name, fn) => {
    try {
      const out = await fn();
      sourcesOk.push(name);
      return out;
    } catch (err) {
      sourcesFailed.push(`${name}: ${err.message}`);
      return null;
    }
  };

  const isEtf = ETF_SYMBOLS.has(symbol);
  const hasAlpaca = Boolean(process.env.ALPACA_API_KEY && process.env.ALPACA_API_SECRET);
  const [benzinga, yahoo, google, fhNews, secIns, fhIns, analysts] = await Promise.all([
    hasAlpaca
      ? run('Benzinga (Alpaca)', () => newsFromBenzingaAlpaca(symbol, nowMs)).then((r) => r || run('Benzinga (Google News)', () => newsFromBenzingaGoogle(symbol)))
      : run('Benzinga (Google News)', () => newsFromBenzingaGoogle(symbol)),
    run('Yahoo Finance', () => newsFromYahoo(symbol)),
    run('Google News', () => newsFromGoogle(symbol, companyName)),
    finnhubKey ? run('Finnhub noticias', () => newsFromFinnhub(symbol, finnhubKey, nowMs)) : null,
    isEtf ? null : run('SEC EDGAR', () => insidersFromSec(symbol, nowMs)),
    finnhubKey && !isEtf ? run('Finnhub insiders', () => insidersFromFinnhub(symbol, finnhubKey, nowMs)) : null,
    finnhubKey && !isEtf ? run('Finnhub analistas', () => recommendationTrend(symbol, finnhubKey)) : null
  ]);

  const evidence = [];

  // --- Prensa: titulares únicos de todas las fuentes, con más peso a los recientes ---
  const seen = new Set();
  const headlines = [...(benzinga || []), ...(yahoo || []), ...(google || []), ...(fhNews || [])].filter((h) => {
    const key = h.title.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').slice(0, 80);
    if (!h.title || seen.has(key)) return false;
    seen.add(key);
    if (h.publishedAt && nowMs - new Date(h.publishedAt).getTime() > 7 * 86400000) return false;
    return true;
  });

  let newsScore = 0;
  let bullCount = 0;
  let bearCount = 0;
  for (const h of headlines) {
    const c = classifyHeadline(h.title);
    if (!c) continue;
    const ageH = h.publishedAt ? (nowMs - new Date(h.publishedAt).getTime()) / 3600000 : 24;
    const recency = ageH <= 72 ? 1 : 0.5;
    const impact = Number(((c.dir > 0 ? WEIGHTS.newsBull : WEIGHTS.newsBear) * recency).toFixed(2));
    newsScore += impact;
    if (c.dir > 0) bullCount++; else bearCount++;
    evidence.push({
      type: 'NEWS', impact,
      reason: `${c.dir > 0 ? 'Titular alcista' : 'Titular de cautela'} (${c.why})`,
      title: h.title, source: h.source, url: h.url, publishedAt: h.publishedAt
    });
  }
  newsScore = Math.round(Math.max(-WEIGHTS.newsCap, Math.min(WEIGHTS.newsCap, newsScore)) * 100) / 100 + 0;

  // --- Insiders: SEC directo y, si hay clave, Finnhub (se unen por nombre) ---
  const buyers = new Map();
  const sellers = new Map();
  for (const src of [secIns, fhIns].filter(Boolean)) {
    for (const b of src.buyers) if (!buyers.has(b.name)) buyers.set(b.name, { ...b, source: src.source });
  }
  // Ventas: la SEC distingue las programadas (10b5-1); Finnhub no, así que solo se usa si la SEC falla.
  for (const s of (secIns || fhIns)?.sellers || []) if (!sellers.has(s.name)) sellers.set(s.name, { ...s, source: (secIns || fhIns).source });
  let insiderScore = 0;
  const fmtUsd = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)} M$` : v >= 1e3 ? `${(v / 1e3).toFixed(0)} k$` : `${v.toFixed(0)} $`);
  if (buyers.size) {
    const list = [...buyers.values()];
    const total = list.reduce((a, b) => a + b.value, 0);
    const impact = buyers.size >= 3 ? WEIGHTS.insiderClusterBuy : WEIGHTS.insiderBuy;
    insiderScore += impact;
    evidence.unshift({
      type: 'INSIDER', impact,
      reason: buyers.size >= 3 ? `Compras en grupo: ${buyers.size} insiders compran (30 días, ${fmtUsd(total)})` : `Compra en mercado de ${buyers.size} insider(s) en 30 días (${fmtUsd(total)})`,
      title: list.slice(0, 3).map((b) => `${b.name}${b.role ? ` (${b.role})` : ''}`).join(', '),
      source: list[0].source, url: list[0].url
    });
  }
  if (sellers.size >= 3) {
    const list = [...sellers.values()];
    const total = list.reduce((a, b) => a + b.value, 0);
    insiderScore += WEIGHTS.insiderClusterSell;
    evidence.push({
      type: 'INSIDER', impact: WEIGHTS.insiderClusterSell,
      reason: `Ventas en grupo: ${sellers.size} insiders venden (30 días, ${fmtUsd(total)})`,
      title: list.slice(0, 3).map((s) => `${s.name}${s.role ? ` (${s.role})` : ''}`).join(', '),
      source: list[0].source, url: list[0].url
    });
  }

  // --- Analistas: cambio en el % de recomendaciones de compra respecto al mes anterior ---
  let analystScore = 0;
  if (analysts) {
    const delta = analysts.latestShare - analysts.prevShare;
    if (Math.abs(delta) >= 0.05) {
      analystScore = delta > 0 ? WEIGHTS.analystShift : -WEIGHTS.analystShift;
      evidence.push({
        type: 'ANALYST', impact: analystScore,
        reason: `Analistas: ${(analysts.latestShare * 100).toFixed(0)} % recomiendan comprar (antes ${(analysts.prevShare * 100).toFixed(0)} %)`,
        title: `Periodo ${analysts.latest.period}: ${analysts.latest.strongBuy + analysts.latest.buy} compra · ${analysts.latest.hold} mantener · ${analysts.latest.sell + analysts.latest.strongSell} venta`,
        source: 'Finnhub (consenso de analistas)', url: `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/analysis`
      });
    }
  }

  const bias = Number(Math.max(-1.5, Math.min(1.5, newsScore + insiderScore + analystScore)).toFixed(2));
  const label = bias >= 0.35 ? 'ALCISTA' : bias <= -0.35 ? 'CAUTELA / BAJISTA' : 'NEUTRAL';

  const parts = [];
  parts.push(`Prensa ${newsScore >= 0 ? '+' : ''}${newsScore.toFixed(2)} (${bullCount} alcistas / ${bearCount} de cautela de ${headlines.length} titulares)`);
  if (secIns || fhIns) parts.push(`Insiders ${insiderScore >= 0 ? '+' : ''}${insiderScore.toFixed(2)} (${buyers.size} compran / ${sellers.size} venden${secIns?.plannedSales ? `; ${secIns.plannedSales} ventas programadas 10b5-1 no cuentan` : ''})`);
  else if (isEtf) parts.push('Insiders: no aplica (ETF)');
  if (analysts) parts.push(`Analistas ${analystScore >= 0 ? '+' : ''}${analystScore.toFixed(2)}`);

  // Orden: lo que más pesa primero
  evidence.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  return {
    schema: 4,
    symbol,
    bias,
    label,
    components: { news: Number(newsScore.toFixed(2)), insiders: Number(insiderScore.toFixed(2)), analysts: analystScore },
    summary: parts.join(' · '),
    headlinesScanned: headlines.length,
    sources: sourcesOk,
    sourcesFailed,
    evidence: evidence.slice(0, 10),
    updatedAt: new Date(nowMs).toISOString()
  };
}
