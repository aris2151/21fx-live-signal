const escAI=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const listAI=value=>Array.isArray(value)?value:value==null?[]:[value];
const labelDirectionAI=v=>v==="BUY"?"BELI":v==="SELL"?"JUAL":"TUNGGU";
const textAI=value=>{
 if(value==null)return "";
 if(typeof value==="string")return value;
 if(typeof value==="number"||typeof value==="boolean")return String(value);
 if(Array.isArray(value))return value.map(textAI).filter(Boolean).join(" · ");
 if(typeof value==="object"){
  const preferred=value.headline||value.event||value.title||value.description||value.summary||value.scenario||value.explanation;
  if(preferred)return textAI(preferred);
  return Object.entries(value).map(([k,v])=>k.replace(/_/g," ")+": "+textAI(v)).filter(x=>!/: $/.test(x)).join(" · ");
 }
 return "";
};
const renderAI=value=>escAI(textAI(value)).replace(/\n/g,"<br>");
async function loadIntelligence(){
 try{
  const r=await fetch("/api/market-intelligence",{cache:"no-store"});
  if(!r.ok)throw Error("HTTP "+r.status);
  const data=await r.json(),items=data.analyses||[];
  const age=s=>s<60?s+" dtk":Math.round(s/60)+" mnt";
  const cards=items.map(x=>{
   const a=x.analysis||{},p=a.trade_plan||{},stale=x.age_seconds>7200;
   let html='<div class="card ai-card"><div class="assethead"><div><div class="symbol">'+escAI(x.symbol)+' · RISET PASAR AI</div><div class="direction '+(p.direction==="BUY"?"positive":p.direction==="SELL"?"negative":"neutral")+'">'+escAI(labelDirectionAI(p.direction||"WAIT"))+'</div></div><span class="badge '+(stale?"bad":"good")+'">'+(stale?"KEDALUWARSA":(x.model==="technical-fallback"?"ANALISIS TEKNIKAL · ":"ANALIS AI · ")+age(x.age_seconds))+'</span></div>';
   html+='<div class="reason"><b>Ringkasan pasar</b><br>'+escAI(textAI(a.market_context||a.trend_summary||"Belum tersedia"))+'</div>';
   if(a.market_regime||a.analyst_thesis||a.decision_explanation){html+='<div class="sectionhead"><h2>Penalaran AI</h2><span>DASAR ANALISIS</span></div><div class="reason"><b>Kondisi pasar:</b> '+escAI(a.market_regime||"—")+'<br><b>Tesis:</b> '+escAI(a.analyst_thesis||"—")+'<br><br><b>Alasan keputusan:</b> '+escAI(a.decision_explanation||"—")+'</div>';}
   const checks=[...listAI(a.quantitative_checks),...listAI(a.bull_triggers).map(v=>"Pemicu naik: "+textAI(v)),...listAI(a.bear_triggers).map(v=>"Pemicu turun: "+textAI(v))];
   if(checks.length){html+='<div class="sectionhead"><h2>Pemeriksaan angka & pemicu</h2></div><div class="reasonlist">';checks.forEach(v=>{html+='<div class="reasonitem"><b>'+escAI(textAI(v))+'</b></div>'});html+='</div>';}
   html+='<div class="sectionhead"><h2>Analisis beberapa kerangka waktu</h2><span>M5 / M15 / H1</span></div><div class="reasonlist">';
   const alignment=a.timeframe_alignment;
   if(alignment&&typeof alignment==="object"&&!Array.isArray(alignment))Object.entries(alignment).forEach(([k,v])=>{html+='<div class="reasonitem"><span>'+escAI(k)+'</span><b>'+escAI(textAI(v))+'</b></div>'});
   else if(alignment)html+='<div class="reasonitem"><span>Ringkasan</span><b>'+escAI(textAI(alignment))+'</b></div>';
   html+='</div><div class="sectionhead"><h2>Bukti teknikal & fundamental</h2></div><div class="reasonlist">';
   [...listAI(a.technical_evidence),...listAI(a.fundamental_drivers)].forEach((v,i)=>{html+='<div class="reasonitem"><span>FAKTOR '+(i+1)+'</span><b>'+escAI(textAI(v))+'</b></div>'});
   html+='</div><div class="sectionhead"><h2>Skenario pasar</h2></div><div class="reason"><b>Skenario naik:</b><br>'+renderAI(a.bull_case||"—")+'<br><br><b>Skenario turun:</b><br>'+renderAI(a.bear_case||"—")+'</div>';
   html+='<div class="sectionhead"><h2>Rencana transaksi</h2></div><div class="reasonlist">';
   [["Titik masuk",p.entry_zone],["Batas pembatalan",p.invalidation],["Batas rugi",p.stop_loss],["Ambil untung 1",p.take_profit_1],["Ambil untung 2",p.take_profit_2],["Ambil untung 3",p.take_profit_3],["Risiko/Imbal hasil",p.risk_reward]].forEach(([k,v])=>{html+='<div class="reasonitem"><span>'+k+'</span><b>'+escAI(v||"—")+'</b></div>'});
   const rawConfidence=Number(a.confidence),confidencePct=Number.isFinite(rawConfidence)?(rawConfidence>=0&&rawConfidence<=1?Math.round(rawConfidence*100):Math.round(rawConfidence)):null;
   html+='</div><div class="reason"><b>Risiko:</b> '+escAI(listAI(a.risk_alerts).map(textAI).join(" · ")||"Tidak ada catatan terverifikasi.")+'<br><b>Kualitas data:</b> '+escAI(a.data_quality||"—")+'<br><b>Tingkat keyakinan:</b> '+escAI(confidencePct??"—")+'/100 (bukan probabilitas profit)</div>';
   html+='<div class="sectionhead"><h2>Sumber informasi</h2></div><div class="reasonlist">';
   listAI(a.sources).forEach(s=>{const item=typeof s==="string"?{name:s}:s;html+='<div class="reasonitem"><span>'+escAI(item.name||textAI(item)||"Sumber")+'</span><b>'+(item.url?'<a href="'+escAI(item.url)+'" target="_blank" rel="noopener">Buka sumber ↗</a>':"—")+'</b></div>'});
   html+='</div></div>';return html;
  }).join("");
  const box=document.getElementById("ai-analysis");
  if(box)box.innerHTML=cards||'<div class="card empty">Analisis AI belum tersedia. Menunggu hasil analisis berikutnya dari mesin 21FX.</div>';
  let news=[],events=[];
  items.forEach(x=>{listAI(x.analysis?.news_today).forEach(n=>news.push(typeof n==="string"?{headline:n,symbol:x.symbol}:{...n,symbol:x.symbol}));listAI(x.analysis?.economic_calendar).forEach(n=>events.push(typeof n==="string"?{event:n,symbol:x.symbol}:{...n,symbol:x.symbol}))});
  const nb=document.getElementById("news-intelligence");
  if(nb){
   let html='<div class="card"><div class="sectionhead"><h2>Berita & Peristiwa Hari Ini</h2><span>RISET WEB AI</span></div>';
   if(!news.length)html+='<div class="reason">Belum ada berita terverifikasi yang tersimpan. Ini bukan berarti tidak ada berita.</div>';
   news.forEach(n=>{const item=typeof n==="string"?{headline:n}:n;html+='<div class="reasonitem"><span>'+escAI(item.symbol||"")+' · '+escAI(item.impact||"")+'</span><b>'+escAI(item.headline||textAI(item))+'<br><small>'+escAI(item.time||"")+' · '+escAI(item.source||"")+'</small>'+(item.url?'<br><a href="'+escAI(item.url)+'" target="_blank" rel="noopener">Baca sumber ↗</a>':"")+'</b></div>'});
   html+='<div class="sectionhead"><h2>Kalender Ekonomi</h2><span>DAMPAK</span></div>';
   if(!events.length)html+='<div class="reason">Belum ada jadwal terverifikasi yang tersimpan.</div>';
   events.forEach(e=>{const item=typeof e==="string"?{event:e}:e;html+='<div class="reasonitem"><span>'+escAI(item.time_utc||item.time||"")+' · '+escAI(item.impact||"")+'</span><b>'+escAI(item.event||textAI(item))+'<br><small>Perkiraan: '+escAI(item.consensus||"—")+' · Sebelumnya: '+escAI(item.previous||"—")+'</small>'+(item.url?'<br><a href="'+escAI(item.url)+'" target="_blank" rel="noopener">Sumber ↗</a>':"")+'</b></div>'});
   nb.innerHTML=html+'</div>';
  }
 }catch(e){console.warn("AI intelligence load",e);const b=document.getElementById("ai-analysis");if(b)b.innerHTML='<div class="card empty">Riset AI belum dapat dimuat: '+escAI(e.message)+'</div>';}
}
loadIntelligence();setInterval(loadIntelligence,300000);
