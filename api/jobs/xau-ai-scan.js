import { ai, db, scheduler } from "hatchable";

export const methods = ["POST"];
export const access = "scheduler";

export default async function(req,res) {
  const q = await db.query(
    "SELECT symbol,bid,ask,spread,timeframe,candles,received_at,broker_time FROM market_snapshots WHERE symbol='XAUUSD' AND source='public_feed' ORDER BY received_at DESC LIMIT 1"
  );
  const row = q.rows[0];
  if (!row || Date.now() - new Date(row.received_at).getTime() > 120000) {
    return res.json({ ok:false, skipped:true, reason:"Data Exness Trading API XAUUSD belum masuk atau sudah kedaluwarsa." });
  }
  const candles = Array.isArray(row.candles) ? row.candles.slice(-100) : [];
  if (candles.length < 30) return res.json({ok:false,skipped:true,reason:"Data candle belum cukup."});
  const snapshot = {
    symbol:"XAUUSD", bid:Number(row.bid), ask:Number(row.ask), spread:Number(row.spread),
    timeframe:row.timeframe, broker_time:row.broker_time, received_at:row.received_at, candles
  };
  const result = await ai.generateText({
    model:"gemini",
    purpose:"xauusd-live-market-analysis",
    maxTokens:3000,
    system:`Anda adalah analis pasar XAUUSD profesional yang objektif dan skeptis. Anda harus memisahkan FAKTA DATA EXNESS API, INFORMASI BERITA/MACRO TERKINI, dan INTERPRETASI. Jangan mengarang harga, berita, level, indikator, atau peristiwa. Gunakan pencarian web untuk memeriksa kalender ekonomi, berita berdampak tinggi, pergerakan USD, imbal hasil obligasi AS, dan sentimen emas terbaru. Data candle dari MT5 adalah sumber harga utama. Jangan mengeluarkan sinyal jika data tidak cukup, spread tidak wajar, berita berdampak tinggi terlalu dekat, atau arah tidak jelas. Tidak menjanjikan profit. Berikan hasil dalam JSON valid saja dengan schema: { "status":"READY|WAIT|NO_TRADE", "bias":"BULLISH|BEARISH|RANGE|UNCLEAR", "confidence":0-100, "summary":"...", "market_structure":"...", "technical_read":"...", "macro_news":"...", "risk_events":["..."], "key_levels":{"support":["..."],"resistance":["..."]}, "trade_plan":{"direction":"BUY|SELL|NONE","entry_zone":"...","stop_loss":"...","take_profit_1":"...","take_profit_2":"...","take_profit_3":"...","risk_reward":"...","invalidation":"..."}, "reasons":["..."], "data_quality":"...", "as_of":"ISO timestamp" }. Bila tidak ada setup, trade_plan.direction harus NONE dan jelaskan sebabnya. Harga harus konsisten dengan snapshot.`,
    prompt:`Analisis XAUUSD sekarang menggunakan snapshot harga publik biquote berikut. Lakukan pencarian web untuk berita dan kalender ekonomi terkini; sebutkan sumber dan waktu berita jika tersedia. Jangan gunakan BTCUSD. Snapshot JSON:\n${JSON.stringify(snapshot)}\n\nBerikan analisis untuk keputusan intraday dan swing pendek. Periksa struktur candle, momentum, volatilitas, level penting, sesi pasar, risiko berita, dan skenario bullish/bearish. Output JSON saja.`,
    tools:[{google_search:{}}]
  });
  if (result.finishReason === "length") return res.status(502).json({ok:false,error:"Analisis AI terpotong; coba ulang."});
  let parsed;
  try {
    const clean = result.text.replace(/^```json\s*/i,"").replace(/^```\s*/,"").replace(/\s*```$/,"");
    parsed = JSON.parse(clean);
  } catch(e) {
    return res.status(502).json({ok:false,error:"AI menghasilkan format yang tidak valid.",raw:result.text.slice(0,1200)});
  }
  await db.query(
    "INSERT INTO ai_market_analysis (symbol,analysis,model) VALUES ('XAUUSD',$1::jsonb,'gemini')",
    [JSON.stringify(parsed)]
  );
  await db.query("UPDATE ai_scan_state SET last_requested_at=NOW() WHERE id=1");
  await scheduler.at(new Date(Date.now()+10*60*1000), "/api/jobs/xau-ai-scan", { name:"xau-ai-scan" });
  return res.json({ok:true,analysis:parsed,model:"gemini",generated_at:new Date().toISOString(),usage:result.usage});
}