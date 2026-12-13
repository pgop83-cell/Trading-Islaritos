import fs from 'node:fs';
import path from 'node:path';

const TICKERS = [
  'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL',
  'META', 'TSLA', 'JPM', 'V', 'XOM',
  'SPY', 'QQQ', 'AMD', 'NFLX', 'UNH'
];

const OUTPUT_PATH = path.resolve('worker/data/company_history.json');

export async function fetchYahoo1Y(ticker) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=1y&interval=1d`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${ticker}`);

  const json = await res.json();
  const result = json?.chart?.result?.[0];
  if (!result) throw new Error(`Sin datos en Yahoo para ${ticker}`);

  const timestamps = result.timestamp || [];
  const quote = result.indicators?.quote?.[0] || {};
  const points = [];

  for (let i = 0; i < timestamps.length; i++) {
    const close = quote.close?.[i];
    if (close == null || Number.isNaN(close)) continue;

    points.push({
      ts: new Date(timestamps[i] * 1000).toISOString(),
      open: Number((quote.open?.[i] ?? close).toFixed(4)),
      high: Number((quote.high?.[i] ?? close).toFixed(4)),
      low: Number((quote.low?.[i] ?? close).toFixed(4)),
      close: Number(close.toFixed(4)),
      signal: 'HOLD',
      score: 0
    });
  }

  return points.slice(-2500);
}

export async function seedCompanyHistory(tickers = TICKERS, outputPath = OUTPUT_PATH) {
  let existing = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    symbols: {}
  };

  if (fs.existsSync(outputPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
    } catch {}
  }

  const output = {
    schemaVersion: existing.schemaVersion || 1,
    updatedAt: new Date().toISOString(),
    symbols: { ...(existing.symbols || {}) }
  };

  for (const rawTicker of tickers) {
    const ticker = String(rawTicker).trim().toUpperCase();
    if (!ticker) continue;
    try {
      process.stdout.write(`Descargando 1 año de ${ticker}... `);
      const points = await fetchYahoo1Y(ticker);
      const prev = output.symbols[ticker] || {};

      output.symbols[ticker] = {
        points,
        events: Array.isArray(prev.events) ? prev.events : [],
        stats: prev.stats || {
          wins: 0,
          losses: 0,
          totalNetPnl: 0,
          avgMarginPct: 0,
          dynamicScoreBoost: 0
        }
      };
      console.log(`OK (${points.length} velas)`);
    } catch (err) {
      console.log(`ERROR: ${err.message}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2), 'utf8');
  console.log(`Guardado correctamente en: ${outputPath}`);
  return output;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isDirectRun) {
  seedCompanyHistory();
}
