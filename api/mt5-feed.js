import { config, db } from "hatchable";

export const methods = ["POST"];
export const access = "public";

function safeEqual(a,b){
  a=String(a||""); b=String(b||"");
  if(a.length!==b.length) return false;
  let diff=0;
  for(let i=0;i<a.length;i++) diff |= a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
function validNum(v){ return typeof v==="number" && Number.isFinite(v); }

export default async function(req,res){
  const token=await config.get("MT5_BRIDGE_TOKEN");
  const auth=String(req.headers?.authorization||"");
  const supplied=auth.startsWith("Bearer ")?auth.slice(7):"";
  if(!token || !safeEqual(supplied,token)) return res.status(401).json({ok:false,error:"unauthorized"});
  const b=req.body||{};
  const symbol=String(b.symbol||"").toUpperCase();
  const timeframe=String(b.timeframe||"").toUpperCase();
  if(!["XAUUSD","BTCUSD"].includes(symbol)) return res.status(400).json({ok:false,error:"symbol_not_allowed"});
  if(!["M5","M15","H1"].includes(timeframe)) return res.status(400).json({ok:false,error:"timeframe_not_allowed"});
  if(!validNum(b.bid)||!validNum(b.ask)||b.bid<=0||b.ask<b.bid) return res.status(400).json({ok:false,error:"invalid_quote"});
  if(!Array.isArray(b.candles)||b.candles.length<60||b.candles.length>300) return res.status(400).json({ok:false,error:"candles_must_contain_60_to_300_bars"});
  const candles=b.candles.map(c=>({
    time:String(c.time||""),
    open:Number(c.open),high:Number(c.high),low:Number(c.low),close:Number(c.close),
    volume:Number(c.volume||0)
  }));
  for(const c of candles){
    if(!c.time||![c.open,c.high,c.low,c.close].every(Number.isFinite)||c.high<c.low||c.high<Math.max(c.open,c.close)||c.low>Math.min(c.open,c.close))
      return res.status(400).json({ok:false,error:"invalid_candle"});
  }
  const brokerTime=b.broker_time?new Date(b.broker_time):null;
  if(brokerTime && !Number.isFinite(brokerTime.getTime())) return res.status(400).json({ok:false,error:"invalid_broker_time"});
  const spread=validNum(b.spread)?b.spread:b.ask-b.bid;
  await db.query(
    "INSERT INTO market_snapshots (symbol,bid,ask,spread,timeframe,candles,broker_time,source) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,'mt5_bridge')",
    [symbol,b.bid,b.ask,spread,timeframe,JSON.stringify(candles),brokerTime?brokerTime.toISOString():null]
  );
  return res.json({ok:true,symbol,timeframe,candles:candles.length,source:"mt5_bridge",received_at:new Date().toISOString()});
}