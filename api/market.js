import { db } from "hatchable";

export const access = "public";
export const methods = ["GET"];

const BASE = "https://biquote.io/api";
const SYMBOLS = ["XAUUSD", "BTCUSD"];

async function loadSymbol(symbol) {
  const [quoteRes, candleRes] = await Promise.all([
    fetch(`${BASE}/${symbol}?allowStale=false`, { signal: AbortSignal.timeout(8000) }),
    fetch(`${BASE}/${symbol}/ohlc?interval=5m&limit=120`, { signal: AbortSignal.timeout(8000) })
  ]);
  if (!quoteRes.ok || !candleRes.ok) throw new Error(`${symbol}: provider HTTP ${quoteRes.status}/${candleRes.status}`);
  const quote = await quoteRes.json();
  const chart = await candleRes.json();
  const candles = Array.isArray(chart.bars) ? chart.bars : [];
  const age = Number(quote.quoteAgeSeconds ?? 0);
  if (!Number.isFinite(Number(quote.bid)) || !Number.isFinite(Number(quote.ask)) || candles.length < 30 || quote.stale === true || age > 120) {
    throw new Error(`${symbol}: data stale or insufficient candles`);
  }
  const snapshot = {
    symbol, bid: Number(quote.bid), ask: Number(quote.ask),
    spread: Number(quote.spread ?? (Number(quote.ask)-Number(quote.bid))),
    timeframe: "M5", candles, broker_time: quote.timestamp || null,
    source: "public_feed", received_at: new Date().toISOString(),
    provider: quote.source || "biquote"
  };
  await db.query(
    "INSERT INTO market_snapshots (symbol,bid,ask,spread,timeframe,candles,broker_time,source) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,'public_feed')",
    [snapshot.symbol,snapshot.bid,snapshot.ask,snapshot.spread,snapshot.timeframe,JSON.stringify(candles),snapshot.broker_time]
  );
  return {
    symbol, connected: true, stale: false, bid: snapshot.bid, ask: snapshot.ask,
    mid: (snapshot.bid+snapshot.ask)/2, spread: snapshot.spread,
    timeframe: "M5", candles, received_at: snapshot.received_at,
    broker_time: snapshot.broker_time, provider: snapshot.provider,
    age_seconds: age, market_state: quote.marketState || "unknown"
  };
}

export default async function(req,res) {
  const results = await Promise.all(SYMBOLS.map(async symbol => {
    try { return await loadSymbol(symbol); }
    catch (error) {
      const q = await db.query(
        "SELECT symbol,bid,ask,spread,timeframe,candles,received_at,broker_time FROM market_snapshots WHERE symbol=$1 AND source='public_feed' ORDER BY received_at DESC LIMIT 1",
        [symbol]
      );
      const row = q.rows[0];
      return row ? {
        symbol, connected:false, stale:true, bid:Number(row.bid), ask:Number(row.ask),
        spread:Number(row.spread), timeframe:row.timeframe, candles:row.candles || [],
        received_at:row.received_at, broker_time:row.broker_time,
        error:error.message, age_seconds:Math.max(0,Math.round((Date.now()-new Date(row.received_at).getTime())/1000))
      } : { symbol, connected:false, stale:true, error:error.message };
    }
  }));
  const a = await db.query("SELECT analysis,model,created_at FROM ai_market_analysis WHERE symbol='XAUUSD' ORDER BY created_at DESC LIMIT 1");
  const latest = a.rows[0] || null;
  return res.json({
    updated_at:new Date().toISOString(),
    provider:"sumber data pasar publik Biquote",
    assets:results,
    market:results.find(x=>x.symbol==="XAUUSD") || {connected:false},
    ai:latest ? {available:true,analysis:latest.analysis,model:latest.model,created_at:latest.created_at,age_seconds:Math.max(0,Math.round((Date.now()-new Date(latest.created_at).getTime())/1000))} : {available:false,message:"Analisis AI menunggu proses pemindaian."}
  });
}
