import { config, db } from "hatchable";
export const access="public";
export const methods=["GET"];
export default async function(req,res) {
 const token=await config.get("MT5_BRIDGE_TOKEN");
 const q=await db.query("SELECT symbol,MAX(received_at) AS received_at FROM market_snapshots WHERE source='mt5_bridge' AND symbol IN ('XAUUSD','BTCUSD') GROUP BY symbol");
 const now=Date.now();
 const feeds={};
 for(const row of q.rows){
  const age=Math.max(0,Math.round((now-new Date(row.received_at).getTime())/1000));
  feeds[row.symbol]={connected:age<=90,age_seconds:age,last_received_at:row.received_at};
 }
 const xau=!!feeds.XAUUSD?.connected,btc=!!feeds.BTCUSD?.connected;
 const connected=xau&&btc;
 return res.json({
  provider:"Exness MT5 via 21FX read-only bridge",
  mode:"READ_ONLY",
  bridge_token_configured:typeof token==="string"&&token.length>=24,
  feed_connected:connected,
  feeds,
  connector_status:connected?"LIVE":(xau||btc?"PARTIAL":"WAITING_FOR_MT5_BRIDGE"),
  message:connected?"Data XAUUSD dan BTCUSD diterima dari MT5 dalam 90 detik terakhir.": "Belum ada data MT5 bridge yang segar untuk kedua simbol. Pasang dan jalankan EA 21FX MT5 Data Bridge pada terminal Exness MT5.",
  trading_enabled:false,
  execution_endpoints_enabled:false
 });
}