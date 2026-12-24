import { ai, db, config } from "hatchable";

export const methods = ["POST"];
export const access = "scheduler";

function num(x){const n=Number(x);return Number.isFinite(n)?n:null}
function barTime(x){
 const raw=String(x.openTime||x.time||"");
 let t=Date.parse(raw);
 if(!Number.isFinite(t))t=Date.parse(raw.replace(/\./g,"-").replace(" ","T")+"Z");
 return Number.isFinite(t)?t:0;
}
function chronological(bars){return bars.slice().sort((a,b)=>barTime(a)-barTime(b));}
function ema(v,n){if(v.length<n)return null;const k=2/(n+1);let x=v.slice(0,n).reduce((a,b)=>a+b,0)/n;for(let i=n;i<v.length;i++)x=v[i]*k+x*(1-k);return x}
function indicators(bars){
 const b=chronological(bars).filter(x=>[x.open,x.high,x.low,x.close].every(v=>num(v)!==null)&&!x.isOpen);
 const c=b.map(x=>num(x.close));if(c.length<60)return {error:"insufficient_candles",count:c.length};
 let gain=0,loss=0;for(let i=c.length-14;i<c.length;i++){const d=c[i]-c[i-1];if(d>0)gain+=d;else loss-=d}
 const rsi=loss===0?100:100-100/(1+gain/loss);
 let tr=0;for(let i=b.length-14;i<b.length;i++){const prev=c[i-1];tr+=Math.max(num(b[i].high)-num(b[i].low),Math.abs(num(b[i].high)-prev),Math.abs(num(b[i].low)-prev))}
 const recent=b.slice(-30),last=b.at(-1),prev=b.at(-2),lastRange=num(last.high)-num(last.low),body=Math.abs(num(last.close)-num(last.open));
 const e12=ema(c,12),e26=ema(c,26),macdLine=e12-e26;
 const macdSeries=c.map((_,i)=>i<35?null:ema(c.slice(0,i+1),12)-ema(c.slice(0,i+1),26)).filter(Number.isFinite);
 const macdSignal=macdSeries.length>=9?ema(macdSeries,9):null;
 const recentHigh=Math.max(...recent.map(x=>num(x.high))),recentLow=Math.min(...recent.map(x=>num(x.low)));
 return {last:c.at(-1),ema9:ema(c,9),ema21:ema(c,21),ema55:ema(c,55),rsi14:rsi,atr14:tr/14,macd:{line:macdLine,signal:macdSignal,histogram:macdSignal===null?null:macdLine-macdSignal},candle_structure:{open:num(last.open),high:num(last.high),low:num(last.low),close:num(last.close),body_to_range:lastRange?body/lastRange:null,upper_wick:lastRange?num(last.high)-Math.max(num(last.open),num(last.close)):null,lower_wick:lastRange?Math.min(num(last.open),num(last.close))-num(last.low):null,previous_close:num(prev.close)},swing:{high:recentHigh,low:recentLow,range:recentHigh-recentLow},atr_percent:c.at(-1)?(tr/14)/Math.abs(c.at(-1))*100:null,support:recentLow,resistance:recentHigh,closedCandles:b.length,lastCandle:last,previousCandle:prev};
}
function fallbackAnalysis(symbol,frames,market){
 const f=frames.M5.indicators,m=frames.M15.indicators,h=frames.H1.indicators;
 const dirs=[f,m,h].map(x=>x.ema9>x.ema21&&x.ema21>x.ema55?"BUY":x.ema9<x.ema21&&x.ema21<x.ema55?"SELL":"MIXED");
 const labels=dirs.map(x=>x==="BUY"?"BELI":x==="SELL"?"JUAL":"CAMPURAN");const aligned=dirs.every(x=>x===dirs[0])&&dirs[0]!=="MIXED";
 const direction=aligned?dirs[0]:"WAIT";
 const price=market.mid,atr=f.atr14||0;
 const support=Math.min(f.support,m.support,h.support),resistance=Math.max(f.resistance,m.resistance,h.resistance);
 const entry=price,sl=direction==="BUY"?price-atr*1.5:direction==="SELL"?price+atr*1.5:null;
 const risk=sl===null?null:Math.abs(price-sl);
 const tp=(n)=>direction==="BUY"?price+risk*n:direction==="SELL"?price-risk*n:null;
 return {symbol,as_of:new Date().toISOString(),market_context:"Analisis otomatis berbasis aturan teknikal dari data harga publik. Bukan keluaran model bahasa dan tidak memakai riset berita.",trend_summary:"Arah M5/M15/H1: "+labels.join(" / "),timeframe_alignment:{M5:labels[0]+" · EMA9 "+f.ema9.toFixed(4)+" / EMA21 "+f.ema21.toFixed(4),M15:labels[1]+" · EMA9 "+m.ema9.toFixed(4)+" / EMA21 "+m.ema21.toFixed(4),H1:labels[2]+" · EMA9 "+h.ema9.toFixed(4)+" / EMA21 "+h.ema21.toFixed(4)},technical_evidence:["RSI14 M5: "+f.rsi14.toFixed(1),"ATR14 M5: "+atr.toFixed(4),"Support 30 candle M5: "+f.support,"Resistance 30 candle M5: "+f.resistance],fundamental_drivers:[],news_today:[],economic_calendar:[],bull_case:"Skenario bullish jika harga bertahan di atas EMA21 M15 dan struktur higher-high terjaga.",bear_case:"Skenario bearish jika harga turun di bawah EMA21 M15 dan struktur lower-low terbentuk.",key_levels:{support:[String(support)],resistance:[String(resistance)]},trade_plan:{direction,entry_zone:direction==="WAIT"?"Belum ada entry; tunggu keselarasan M5/M15/H1":String(entry),invalidation:direction==="WAIT"?"Konfirmasi ulang saat timeframe selaras":String(sl),stop_loss:sl===null?"—":String(sl),take_profit_1:tp(1)===null?"—":String(tp(1)),take_profit_2:tp(2)===null?"—":String(tp(2)),take_profit_3:tp(3)===null?"—":String(tp(3)),risk_reward:direction==="WAIT"?"—":"1:1 / 1:2 / 1:3"},risk_alerts:direction==="WAIT"?["Timeframe belum selaras; jangan memaksakan entry."]:["Tidak ada berita atau kalender ekonomi yang diverifikasi oleh fallback teknikal."],confidence:aligned?65:35,data_quality:"Fallback teknikal otomatis; sumber harga: "+(market.source||"feed publik")+". Bukan AI generatif. Berita dan kalender tidak tersedia pada fallback.",sources:[{name:market.source||"Biquote public market feed",url:String(market.source||"").startsWith("Exness MT5")?"https://www.exness.com/":"https://biquote.io"}]};
}
function htmlEscape(value){
 const raw=value&&typeof value==="object"?JSON.stringify(value):String(value??"—");
 return raw.replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));
}
function textList(value){return Array.isArray(value)?value:value==null?[]:[value];}
function fmt(value,digits=2){
 const n=Number(value);return Number.isFinite(n)?n.toLocaleString("en-US",{maximumFractionDigits:digits}):"—";
}
function telegramReport(report){
 const {symbol,market,frames,analysis,mode}=report;
 const plan=analysis.trade_plan||{};
 const digits=symbol==="BTCUSD"?2:3;
 const direction=String(plan.direction||"WAIT").toUpperCase();
 const badge=mode==="AI"?"🤖 ANALIS AI":"⚙️ ANALISIS OTOMATIS";
 const divider="━━━━━━━━━━━━━━━━━━";
 const list=(items)=>textList(items).length?textList(items).slice(0,3).map(x=>"• "+htmlEscape(typeof x==="string"?x:(x.headline||x.event||JSON.stringify(x)))).join("\n"):"Belum ada data terverifikasi.";
 const lines=[
  "🧠 <b>21FX · LAPORAN PASAR</b>",
  "<b>"+htmlEscape(symbol)+"</b>  |  "+badge,
  "🕒 "+htmlEscape(new Date(analysis.as_of||Date.now()).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"}))+" WIB",
  divider,
  "🎯 <b>KEPUTUSAN: "+htmlEscape(direction)+"</b>",
  "Titik masuk: <b>"+htmlEscape(plan.entry_zone||"Tunggu konfirmasi")+"</b>",
  "Batas rugi: "+htmlEscape(plan.stop_loss||"—")+"   |   Batas pembatalan: "+htmlEscape(plan.invalidation||"—"),
  "Target: TP1 "+htmlEscape(plan.take_profit_1||"—")+"  ·  TP2 "+htmlEscape(plan.take_profit_2||"—")+"  ·  TP3 "+htmlEscape(plan.take_profit_3||"—"),
  "Risiko/Imbal hasil "+htmlEscape(plan.risk_reward||"—")+"   |   Tingkat keyakinan "+htmlEscape(analysis.confidence??"—")+"/100",
  divider,
  "💹 <b>HARGA & KUALITAS FEED</b>",
  "Bid <b>"+fmt(market.bid,digits)+"</b>  |  Ask <b>"+fmt(market.ask,digits)+"</b>",
  "Mid "+fmt(market.mid,digits)+"  |  Spread "+fmt(market.spread,symbol==="BTCUSD"?3:2),
  "Usia data harga "+fmt(market.quote_age_seconds,0)+" detik",
  "Sumber: "+htmlEscape(market.source||"Biquote public feed; bukan Exness MT5 terverifikasi"),
  divider,
  "📊 <b>RINGKASAN MULTI-TIMEFRAME</b>"
 ];
 for(const tf of ["M5","M15","H1"]){
  const i=frames[tf]||{};
  lines.push("<b>"+tf+"</b>  Close "+fmt(i.last,digits)+"  |  RSI "+fmt(i.rsi14,1));
  lines.push("EMA 9/21/55  "+fmt(i.ema9,digits)+" / "+fmt(i.ema21,digits)+" / "+fmt(i.ema55,digits));
  lines.push("MACD "+fmt(i.macd?.line,4)+" · Sig "+fmt(i.macd?.signal,4)+" · Hist "+fmt(i.macd?.histogram,4));
  lines.push("ATR "+fmt(i.atr14,digits)+"  |  S "+fmt(i.support,digits)+"  |  R "+fmt(i.resistance,digits));
 }
 lines.push(divider,"🧭 <b>ANALISIS PASAR</b>");
 lines.push("<b>Regime:</b> "+htmlEscape(analysis.market_regime||analysis.market_context||"Tidak tersedia"));
 lines.push("<b>Arah:</b> "+htmlEscape(analysis.trend_summary||"—"));
 lines.push("<b>Tesis:</b> "+htmlEscape(analysis.analyst_thesis||"—"));
 lines.push("<b>Alasan keputusan:</b> "+htmlEscape(analysis.decision_explanation||"—"));
 lines.push("🟢 <b>SKENARIO NAIK</b>\n"+htmlEscape(analysis.bull_case||"—"));
 lines.push("🔴 <b>SKENARIO TURUN</b>\n"+htmlEscape(analysis.bear_case||"—"));
 lines.push("<b>Pemicu naik:</b> "+htmlEscape(textList(analysis.bull_triggers).map(x=>typeof x==="string"?x:JSON.stringify(x)).join(" · ")||"—"));
 lines.push("<b>Pemicu turun:</b> "+htmlEscape(textList(analysis.bear_triggers).map(x=>typeof x==="string"?x:JSON.stringify(x)).join(" · ")||"—"));
 lines.push(divider,"📰 <b>BERITA & KALENDER EKONOMI</b>");
 const news=(analysis.news_today||[]).slice(0,3);
 lines.push("<b>Berita:</b>");
 lines.push(news.length?news.map(n=>"• "+htmlEscape(n.headline)+" · "+htmlEscape(n.impact)+" · "+htmlEscape(n.source)+" · "+htmlEscape(n.time)).join("\n"):"Tidak ada berita terverifikasi pada laporan ini.");
 const events=(analysis.economic_calendar||[]).slice(0,3);
 lines.push("<b>Agenda:</b>");
 lines.push(events.length?events.map(e=>"• "+htmlEscape(e.event)+" · "+htmlEscape(e.impact)+" · "+htmlEscape(e.time_utc)).join("\n"):"Tidak ada agenda ekonomi terverifikasi pada laporan ini.");
 lines.push(divider,"⚠️ <b>RISIKO & CATATAN</b>");
 lines.push(list(analysis.risk_alerts));
 if(analysis.quantitative_checks)lines.push("<b>Uji kuantitatif:</b> "+htmlEscape(typeof analysis.quantitative_checks==="string"?analysis.quantitative_checks:JSON.stringify(analysis.quantitative_checks)));
 lines.push("<b>Kualitas data:</b> "+htmlEscape(analysis.data_quality||"—"));
 lines.push("ℹ️ <i>Confidence bukan probabilitas profit. Sinyal hanya informasi; tidak ada eksekusi order. Feed publik belum terverifikasi sebagai harga Exness MT5.</i>");
 return lines.join("\n");
}
function splitTelegram(text,max=3800){
 const chunks=[];let current="";
 for(const line of text.split("\n")){
  if((current+"\n"+line).length>max&&current){chunks.push(current);current=line;}
  else current=current?current+"\n"+line:line;
 }
 if(current)chunks.push(current);
 return chunks;
}
async function sendTelegramReports(reports){
 const token=await config.get("TELEGRAM_BOT_TOKEN");
 const chatId=await config.get("telegram_chat_id");
 if(!token||!chatId)return {sent:false,reason:"telegram_not_configured"};
 const results=[];
 for(const report of reports){
  for(const part of splitTelegram(telegramReport(report))){
   const response=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({chat_id:String(chatId),text:part,parse_mode:"HTML",disable_web_page_preview:true}),
    signal:AbortSignal.timeout(10000)
   });
   const body=await response.json().catch(()=>({}));
   if(!response.ok||body.ok!==true)throw new Error("Telegram sendMessage failed HTTP "+response.status+" ("+String(body.description||"unknown error").slice(0,160)+")");
   results.push({symbol:report.symbol,message_id:body.result?.message_id});
  }
 }
 return {sent:true,messages:results.length};
}



async function callChatApi(url,key,model,system,prompt,provider){
 const providerNote=provider==="groq"
  ?"Anda memiliki browser_search dan code_interpreter. Gunakan pencarian web untuk berita 24-72 jam terakhir dan kalender minggu ini; gunakan Python bila membantu. Jangan mengarang data. Balas hanya JSON valid dan sertakan URL sumber."
  :"Jalur ini tidak menyediakan pencarian web live atau Python. Jangan mengarang berita, jadwal, actual, forecast, atau sumber; tandai riset berita/kalender belum diverifikasi. Balas hanya JSON valid.";
 const payload={model,messages:[{role:"system",content:system+"\n\n"+providerNote},{role:"user",content:prompt}],temperature:0.2};
 if(provider==="groq"){
  payload.max_completion_tokens=3400;
  payload.reasoning_effort="low";
  payload.tools=[{type:"browser_search"},{type:"code_interpreter"}];
  payload.tool_choice="auto";
 }else{
  payload.max_tokens=3400;
  payload.response_format={type:"json_object"};
 }
 const response=await fetch(url,{
  method:"POST",
  headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json",...(provider==="openrouter"?{"HTTP-Referer":"https://21fx-live-signal.hatchable.site","X-Title":"21FX Live Signal"}:{})},
  body:JSON.stringify(payload),
  signal:AbortSignal.timeout(25000)
 });
 const body=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(provider+" HTTP "+response.status+": "+String(body.error?.message||body.message||"provider request failed").slice(0,180));
 const message=body.choices?.[0]?.message||{};
 const content=message.content;
 if(typeof content!=="string"||!content.trim())throw new Error(provider+" returned empty response");
 const executed=Array.isArray(message.executed_tools)?message.executed_tools:[];
 const toolCalls=executed.map(t=>({name:String(t.name||t.toolName||t.type||t.function?.name||"")})).filter(t=>t.name);
 return {text:content,model:String(body.model||model),usage:body.usage||null,finishReason:body.choices?.[0]?.finish_reason||null,steps:toolCalls.length?[{toolCalls}]:[],providerAttempts:[]};
}
function extractJsonObject(raw){
 const text=String(raw||"").trim();
 const match=text.match(/\{[\s\S]*\}/);
 if(!match)throw new Error("AI tidak mengembalikan objek JSON");
 return JSON.parse(match[0]);
}
function validateAiResult(result,provider){
 if(result.finishReason==="length")throw new Error(provider+" output terpotong");
 result.parsed=extractJsonObject(result.text);
 if(!result.parsed||typeof result.parsed!=="object"||Array.isArray(result.parsed))throw new Error(provider+" JSON bukan objek");
 return result;
}
async function generateWithFailover(system,prompt,symbol){
 const attempts=[];
 const groqKey=await config.get("GROQ_API_KEY");
 if(groqKey){
  try{
   const result=validateAiResult(await callChatApi("https://api.groq.com/openai/v1/chat/completions",groqKey,"openai/gpt-oss-20b",system,prompt,"groq"),"Groq");
   result.providerAttempts=[...attempts,{provider:"groq",ok:true,model:result.model}];
   return result;
  }catch(e){attempts.push({provider:"groq",ok:false,error:String(e.message||e).slice(0,180)});}
 }else attempts.push({provider:"groq",ok:false,error:"API key belum diatur"});
 try{
  const result=await ai.generateText({
   model:"gemini",purpose:"21fx-market-intelligence-"+symbol,maxTokens:6000,temperature:0.2,maxSteps:4,
   system,prompt,tools:[{google_search:{}},{code_execution:{}}]
  });
  validateAiResult(result,"Gemini");
  result.providerAttempts=[...attempts,{provider:"gemini",ok:true,model:String(result.model||"gemini")}];
  return result;
 }catch(e){attempts.push({provider:"gemini",ok:false,error:String(e.message||e).slice(0,180)});}
 const openKey=await config.get("OPENROUTER_API_KEY");
 if(openKey){
  try{
   const result=validateAiResult(await callChatApi("https://openrouter.ai/api/v1/chat/completions",openKey,"openrouter/free",system,prompt,"openrouter"),"OpenRouter");
   result.providerAttempts=[...attempts,{provider:"openrouter",ok:true,model:result.model}];
   return result;
  }catch(e){attempts.push({provider:"openrouter",ok:false,error:String(e.message||e).slice(0,180)});}
 }else attempts.push({provider:"openrouter",ok:false,error:"API key belum diatur"});
 const error=new Error("Semua AI provider gagal: "+attempts.map(x=>x.provider+"="+x.error).join(" | "));
 error.providerAttempts=attempts;
 throw error;
}

async function getData(symbol,interval,preferMt5=true){
 if(preferMt5){
  const tf=interval==="5m"?"M5":interval==="15m"?"M15":"H1";
  const saved=await db.query("SELECT bid,ask,spread,candles,broker_time,received_at FROM market_snapshots WHERE symbol=$1 AND timeframe=$2 AND source='mt5_bridge' AND received_at>NOW()-INTERVAL '90 seconds' ORDER BY received_at DESC LIMIT 1",[symbol,tf]);
  const row=saved.rows[0];
  if(row){
   const age=Math.max(0,(Date.now()-new Date(row.received_at).getTime())/1000);
   const bars=chronological(Array.isArray(row.candles)?row.candles:[]);
   if(age<=90&&bars.length>=60&&Number(row.bid)>0&&Number(row.ask)>=Number(row.bid)){
    const ind=indicators(bars);
    if(!ind.error)return {symbol,interval,bid:Number(row.bid),ask:Number(row.ask),mid:(Number(row.bid)+Number(row.ask))/2,spread:Number(row.spread),quote_time:row.broker_time||row.received_at,quote_age_seconds:age,candles:bars,indicators:ind,source:"Exness MT5 melalui penghubung 21FX"};
   }
  }
 }
 const [q,c]=await Promise.all([
  fetch("https://biquote.io/api/"+symbol+"?allowStale=false",{signal:AbortSignal.timeout(9000)}),
  fetch("https://biquote.io/api/"+symbol+"/ohlc?interval="+interval+"&limit=120",{signal:AbortSignal.timeout(9000)})
 ]);
 if(!q.ok||!c.ok)throw new Error(symbol+" "+interval+" feed HTTP "+q.status+"/"+c.status);
 const quote=await q.json(),chart=await c.json(),bars=chronological(Array.isArray(chart.bars)?chart.bars:[]);
 if(!Number.isFinite(Number(quote.bid))||!Number.isFinite(Number(quote.ask))||quote.stale===true||Number(quote.quoteAgeSeconds||0)>120||bars.length<60)throw new Error(symbol+" "+interval+" stale/insufficient");
 const ind=indicators(bars);
 if(ind.error)throw new Error(symbol+" "+interval+" insufficient closed candles");
 return {symbol,interval,bid:Number(quote.bid),ask:Number(quote.ask),mid:(Number(quote.bid)+Number(quote.ask))/2,spread:Number(quote.spread??Number(quote.ask)-Number(quote.bid)),quote_time:quote.timestamp||null,quote_age_seconds:Number(quote.quoteAgeSeconds||0),candles:bars,indicators:ind,source:"Feed publik Biquote; belum terverifikasi sebagai data Exness MT5"};
}
export default async function(req,res){
 const out=[];
 const telegramReports=[];
 for(const symbol of ["XAUUSD","BTCUSD"]){
  let fallbackFrames=null,fallbackMarket=null;
  try{
   let [m5,m15,h1]=await Promise.all([getData(symbol,"5m"),getData(symbol,"15m"),getData(symbol,"1h")]);
   if(new Set([m5.source,m15.source,h1.source]).size>1){
    [m5,m15,h1]=await Promise.all([getData(symbol,"5m",false),getData(symbol,"15m",false),getData(symbol,"1h",false)]);
   }
   fallbackFrames={M5:{indicators:m5.indicators},M15:{indicators:m15.indicators},H1:{indicators:h1.indicators}};
   fallbackMarket={bid:m5.bid,ask:m5.ask,mid:m5.mid,spread:m5.spread,quote_time:m5.quote_time,quote_age_seconds:m5.quote_age_seconds,source:m5.source};
   const data={symbol,as_of:new Date().toISOString(),market:{bid:m5.bid,ask:m5.ask,mid:m5.mid,spread:m5.spread,quote_time:m5.quote_time,quote_age_seconds:m5.quote_age_seconds,source:m5.source},timeframes:{M5:{source:m5.source,indicators:m5.indicators,candles:m5.candles.slice(-10)},M15:{source:m15.source,indicators:m15.indicators,candles:m15.candles.slice(-6)},H1:{source:h1.source,indicators:h1.indicators,candles:h1.candles.slice(-6)}},analysis_requirements:{must_compare_trend_momentum_structure_volatility:true,must_test_bull_and_bear_scenarios:true,must_identify_pullback_vs_reversal:true,must_check_breakout_and_false_breakout_risk:true,must_explain_wait_decision:true,must_not_invent_levels_or_news:true}};
   const systemPrompt = "WAJIB gunakan Bahasa Indonesia yang jelas dan sederhana untuk seluruh isi analisis, alasan, berita, risiko, dan penjelasan. Jangan gunakan paragraf bahasa Inggris. Istilah teknikal baku seperti BUY, SELL, WAIT, RSI, ATR, EMA, MACD, M5, M15, H1 boleh dipertahankan dan jelaskan artinya dalam Bahasa Indonesia. Anda adalah kepala analis desk trading multi-aset yang skeptis dan berbasis bukti. Analisis regime trend/range/transition, continuation/pullback/reversal/breakout/false breakout, struktur M5/M15/H1, EMA, MACD, RSI, ATR, candle, swing, konflik timeframe, dua skenario bullish dan bearish, pemicu, invalidasi, risiko, spread, dan risk-reward. Gunakan browser search bawaan provider (Google Search pada Gemini atau browser_search pada Groq) untuk mencari berita terbaru dan kalender ekonomi yang relevan bagi XAUUSD dan BTCUSD. Prioritaskan Forex Factory Calendar sebagai rujukan jadwal yang dapat dibuka pengguna, lalu verifikasi berita/kebijakan dengan sumber primer seperti Federal Reserve, BLS, BEA, Treasury, ECB, dan sumber resmi lainnya. Jangan menyalin massal atau mengarang isi kalender; cantumkan waktu dalam WIB, dampak, mata uang, actual/forecast/previous hanya jika benar-benar tersedia, dan tautan sumber. Gunakan Python code execution untuk pemeriksaan kuantitatif jika tersedia; jika tool tidak dipanggil, jangan mengklaim sudah digunakan. Data harga input adalah fakta pasar. Jangan mengarang volume atau level. Pisahkan fakta, sumber, dan interpretasi. Pilih WAIT bila setup tidak berkualitas, data tidak segar, berita berdampak tinggi dekat, atau timeframe bertentangan. Confidence bukan probabilitas profit. Kembalikan JSON valid dengan field symbol, as_of, market_context, market_regime, trend_summary, analyst_thesis, decision_explanation, timeframe_alignment, technical_evidence, fundamental_drivers, news_today, economic_calendar, bull_case, bear_case, bull_triggers, bear_triggers, key_levels, trade_plan (direction, entry_zone, invalidation, stop_loss, take_profit_1, take_profit_2, take_profit_3, risk_reward), risk_alerts, quantitative_checks, confidence, data_quality, sources.";
   const userPrompt = "Tulis seluruh jawaban dalam Bahasa Indonesia yang mudah dipahami pengguna Indonesia. Analisis independen " + symbol + " pada tanggal saat ini. Data harga dan indikator berikut adalah fakta yang tidak boleh diubah: " + JSON.stringify(data) + ". Cari berita 24-72 jam terakhir dan kalender ekonomi minggu berjalan yang relevan, terutama USD untuk emas dan faktor makro/ETF/regulasi untuk BTC. Cari agenda di Forex Factory Calendar dan tautkan halaman kalender; verifikasi kejadian besar dari sumber primer resmi. Berikan hanya peristiwa yang dapat diverifikasi, waktu WIB, impact, forecast/previous/actual bila tersedia. Jelaskan potensi dampak dua arah, tetapi jangan menyimpulkan arah harga hanya dari satu berita. Gunakan Python untuk hitung spread/ATR, jarak ke level, dan risk-reward bila tool tersedia. Uji hipotesis bullish dan bearish, jelaskan bukti yang mendukung/melemahkan masing-masing. Jika tool search atau Python gagal/tidak tersedia, nyatakan eksplisit dan jangan membuat data. Jika berita high-impact akan rilis dalam 60 menit, beri risk_alert dan pertimbangkan WAIT. Output JSON saja.";
   const result = await generateWithFailover(systemPrompt,userPrompt,symbol);
   if(result.finishReason==="length")throw new Error("Gemini output truncated");
   const parsed=result.parsed||extractJsonObject(result.text);
   if(typeof parsed.market_context!=="string"||!parsed.market_context.trim())parsed.market_context=String(parsed.trend_summary||parsed.analyst_thesis||parsed.decision_explanation||"Ringkasan pasar belum tersedia.");
   if(typeof parsed.trend_summary!=="string")parsed.trend_summary=String(parsed.analyst_thesis||"Arah pasar belum dapat disimpulkan.");
   const rawDirection=String(parsed.trade_plan?.direction||"WAIT").toUpperCase();
   const decisionText=String(parsed.decision_explanation||"").trim().toUpperCase();
   let normalizedDirection=rawDirection==="BUY"||rawDirection==="SELL"||rawDirection==="WAIT"?rawDirection:/SELL|SHORT/.test(rawDirection)?"SELL":/BUY|LONG/.test(rawDirection)?"BUY":"WAIT";
   if(rawDirection.includes("WAIT")||rawDirection.includes("NEUTRAL")||decisionText.startsWith("WAIT"))normalizedDirection="WAIT";
   parsed.trade_plan={...(parsed.trade_plan||{}),direction:normalizedDirection};
   const confidence=Number(parsed.confidence);
   parsed.confidence=Number.isFinite(confidence)?Math.max(0,Math.min(100,confidence>=0&&confidence<=1?Math.round(confidence*100):Math.round(confidence))):35;
   parsed.bull_triggers=textList(parsed.bull_triggers);
   parsed.bear_triggers=textList(parsed.bear_triggers);
   parsed.risk_alerts=textList(parsed.risk_alerts);
   const trace=Array.isArray(result.steps)?result.steps:[];
   const calls=trace.flatMap(step=>Array.isArray(step.toolCalls)?step.toolCalls:[]);
   const toolNames=calls.map(call=>String(call.name||call.toolName||call.type||"").toLowerCase());
   const googleUsed=toolNames.some(name=>name.includes("google_search")||name.includes("browser_search")||name.includes("browser."));
   const pythonUsed=toolNames.some(name=>name.includes("code_execution")||name.includes("code_interpreter")||name.includes("python"));
   const sources=Array.isArray(parsed.sources)?parsed.sources:[];
   if(!sources.some(s=>String(s.url||"").includes("biquote.io")))sources.unshift({name:data.market.source,url:"https://biquote.io"});
   parsed.sources=sources;
   parsed.data_quality="Sumber harga: "+data.market.source+". Data Exness MT5 belum diterima kecuali sumber secara eksplisit menyebut bridge MT5.";
   parsed.research_tools={google_search_used:googleUsed,python_execution_used:pythonUsed,tool_calls:toolNames,note:googleUsed?"Provider menjalankan browser search; periksa URL sumber pada hasil.": "Pencarian web tidak terkonfirmasi pada run ini; berita dan kalender tidak boleh dianggap live atau terverifikasi.",web_search_used:googleUsed};
   parsed.ai_provider=String(result.model||"unknown");
   parsed.ai_provider_attempts=Array.isArray(result.providerAttempts)?result.providerAttempts:[];
   const drivers=parsed.fundamental_drivers&&typeof parsed.fundamental_drivers==="object"?parsed.fundamental_drivers:{};
   const rawNews=Array.isArray(parsed.news_today)&&parsed.news_today.length?parsed.news_today:(drivers.news_today||[]);
   const rawCalendar=Array.isArray(parsed.economic_calendar)&&parsed.economic_calendar.length?parsed.economic_calendar:(drivers.economic_calendar||[]);
   parsed.news_today=textList(rawNews).map(n=>typeof n==="string"?{headline:n,source:"",time:"",impact:"",link:""}:{headline:n.headline||n.title||n.event||"Berita pasar",source:n.source||n.publisher||"",time:n.time||n.time_wib||n.published_at||"",impact:n.impact||"",url:n.url||n.link||"",link:n.link||n.url||""});
   parsed.economic_calendar=textList(rawCalendar).map(e=>typeof e==="string"?{event:e,impact:"",time_utc:""}:{event:e.event||e.title||"Agenda ekonomi",impact:e.impact||"",time_utc:e.time_utc||e.time_wib||e.time||"",time:e.time||e.time_wib||e.time_utc||"",currency:e.currency||"",forecast:e.forecast??null,previous:e.previous??null,actual:e.actual??null,url:e.url||e.link||"",link:e.link||e.url||""});
   parsed.market_data_source=data.market.source;
   parsed.research_mode=googleUsed?"AI technical + grounded web research":"AI technical analysis; web research unavailable";
   parsed.research_limitations=[];
   if(!googleUsed)parsed.research_limitations.push("Pencarian web tidak terkonfirmasi pada run ini; berita dan agenda harus dianggap belum terverifikasi.");
   if(!pythonUsed)parsed.research_limitations.push("Python code execution tidak terkonfirmasi; perhitungan harus dapat ditelusuri dari data teknikal yang disediakan.");
   const modelUsed=String(result.model||"gemini");
   await db.query("INSERT INTO ai_market_analysis (symbol,analysis,model) VALUES ($1,$2::jsonb,$3)",[symbol,JSON.stringify(parsed),modelUsed]);
   telegramReports.push({symbol,market:data.market,frames:{M5:m5.indicators,M15:m15.indicators,H1:h1.indicators},analysis:parsed,mode:"AI"});
   out.push({symbol,ok:true,model:modelUsed,analysis:parsed,usage:result.usage,research_tools:parsed.research_tools});
  }catch(e){
   if(fallbackFrames&&fallbackMarket){
    try{
     const fallback=fallbackAnalysis(symbol,fallbackFrames,fallbackMarket);
     await db.query("INSERT INTO ai_market_analysis (symbol,analysis,model) VALUES ($1,$2::jsonb,'technical-fallback')",[symbol,JSON.stringify(fallback)]);
     telegramReports.push({symbol,market:fallbackMarket,frames:{M5:fallbackFrames.M5.indicators,M15:fallbackFrames.M15.indicators,H1:fallbackFrames.H1.indicators},analysis:fallback,mode:"TECH"});
     out.push({symbol,ok:true,mode:"technical-fallback",warning:"Seluruh AI provider tidak tersedia: "+String(e.message||e),provider_attempts:Array.isArray(e.providerAttempts)?e.providerAttempts:[],analysis:fallback});
    }catch(saveError){out.push({symbol,ok:false,error:String(saveError.message||saveError)});}
   }else out.push({symbol,ok:false,error:String(e.message||e)});
  }
 }
 let telegram={sent:false,reason:"no_reports"};
 if(telegramReports.length){try{telegram=await sendTelegramReports(telegramReports);}catch(telegramError){telegram={sent:false,reason:"send_failed",error:String(telegramError.message||telegramError).slice(0,240)};}}
 return res.json({ok:out.some(x=>x.ok),generated_at:new Date().toISOString(),results:out,telegram});
}