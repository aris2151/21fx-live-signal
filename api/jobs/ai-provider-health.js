import { ai, config } from "hatchable";

export const methods=["POST"];
export const access="scheduler";

async function checkChat(url,key,model,provider){
 const started=Date.now();
 const response=await fetch(url,{
  method:"POST",
  headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json",...(provider==="openrouter"?{"HTTP-Referer":"https://21fx-live-signal.hatchable.site","X-Title":"21FX Live Signal"}:{})},
  body:JSON.stringify({model,messages:[{role:"user",content:"Reply exactly OK."}],max_tokens:12,temperature:0}),
  signal:AbortSignal.timeout(10000)
 });
 const body=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error("HTTP "+response.status+": "+String(body.error?.message||body.message||"provider error").slice(0,160));
 return {ok:true,model:String(body.model||model),latency_ms:Date.now()-started};
}
export default async function(req,res){
 const [groqKey,openKey]=await Promise.all([config.get("GROQ_API_KEY"),config.get("OPENROUTER_API_KEY")]);
 const results={};
 if(groqKey){try{results.groq=await checkChat("https://api.groq.com/openai/v1/chat/completions",groqKey,"openai/gpt-oss-20b","groq");}catch(e){results.groq={ok:false,error:String(e.message||e).slice(0,200)};}}
 else results.groq={ok:false,configured:false,error:"GROQ_API_KEY belum diatur"};
 try{
  const started=Date.now();
  const r=await ai.generateText({model:"gemini",purpose:"21fx-provider-healthcheck",maxTokens:12,temperature:0,system:"Reply exactly OK.",prompt:"OK"});
  results.gemini={ok:Boolean(String(r.text||"").trim()),model:String(r.model||"gemini"),latency_ms:Date.now()-started};
  if(!results.gemini.ok)results.gemini.error="Respons kosong";
 }catch(e){results.gemini={ok:false,error:String(e.message||e).slice(0,200)};}
 if(openKey){try{results.openrouter=await checkChat("https://openrouter.ai/api/v1/chat/completions",openKey,"openrouter/free","openrouter");}catch(e){results.openrouter={ok:false,error:String(e.message||e).slice(0,200)};}}
 else results.openrouter={ok:false,configured:false,error:"OPENROUTER_API_KEY belum diatur"};
 return res.json({ok:Object.values(results).some(x=>x.ok),tested_at:new Date().toISOString(),providers:results});
}
