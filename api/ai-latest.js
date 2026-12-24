import { db } from "hatchable";
export const access = "public";
export const methods = ["GET"];
export default async function(req,res){const q=await db.query("SELECT analysis,model,created_at FROM ai_market_analysis WHERE symbol='XAUUSD' ORDER BY created_at DESC LIMIT 1");if(!q.rows.length)return res.json({available:false,message:"Menunggu data pasar Exness Trading API."});const r=q.rows[0];return res.json({available:true,analysis:r.analysis,model:r.model,created_at:r.created_at,age_seconds:Math.round((Date.now()-new Date(r.created_at).getTime())/1000)});}