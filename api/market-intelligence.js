import { db } from "hatchable";
export const access="public";
export const methods=["GET"];
export default async function(req,res){
 const q=await db.query("SELECT DISTINCT ON (symbol) symbol,analysis,model,created_at FROM ai_market_analysis WHERE symbol IN ('XAUUSD','BTCUSD') ORDER BY symbol,created_at DESC");
 const now=Date.now();
 const analyses=q.rows.map(r=>({symbol:r.symbol,analysis:r.analysis,model:r.model,created_at:r.created_at,age_seconds:Math.max(0,Math.round((now-new Date(r.created_at).getTime())/1000))}));
 return res.json({as_of:new Date().toISOString(),analyses});
}