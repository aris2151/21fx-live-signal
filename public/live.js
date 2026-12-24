(()=>{
 const symbols=["XAUUSD","BTCUSD"];
 const $=id=>document.getElementById(id);
 const fmt=(v,d=2)=>Number.isFinite(Number(v))?Number(v).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d}):"—";
 let lastStreamTick=0,streamState="CONNECTING",fallbackBusy=false;
 function status(label,ok){if($("status"))$("status").textContent=label;if($("dot"))$("dot").className="dot "+(ok?"on":"");}
 function paint(t,source){
  if(!t)return;
  const symbol=String(t.symbol||"").toUpperCase();if(!symbols.includes(symbol))return;
  const bid=Number(t.bid),ask=Number(t.ask),mid=Number(t.mid??((bid+ask)/2));
  if(!Number.isFinite(bid)||!Number.isFinite(ask)||!Number.isFinite(mid))return;
  if(source==="stream")lastStreamTick=Date.now();
  const d=2;
  const ticker=[...document.querySelectorAll(".ticker")].find(x=>x.querySelector("small")?.textContent.trim()===symbol);
  if(ticker){const p=ticker.querySelector("b"),n=ticker.querySelector("span");if(p)p.textContent=fmt(mid,d);if(n)n.textContent=source==="stream"?"● HARGA LANGSUNG":"● PEMBARUAN HARGA OTOMATIS";}
  const article=[...document.querySelectorAll("#assets article.card")].find(x=>x.querySelector(".symbol")?.textContent.trim()===symbol);
  if(article){
   const p=article.querySelector(".price"),q=article.querySelector(".quote"),badge=article.querySelector(".assethead .badge");
   if(p)p.textContent=fmt(mid,d);
   if(q)q.innerHTML="BID "+fmt(bid,d)+" &nbsp; ASK "+fmt(ask,d)+"<br>SPREAD "+fmt(Number(t.spread??ask-bid),3)+" · "+(source==="stream"?"TICK":"AUTO");
   if(badge){badge.textContent=source==="stream"?"HARGA LANGSUNG":"PEMBARUAN OTOMATIS";badge.className="badge good";}
  }
  if($("updated"))$("updated").textContent=(source==="stream"?"Pergerakan harga terakhir ":"Harga diperbarui ")+new Date(t.timestamp||Date.now()).toLocaleTimeString("id-ID");
  if($("feedinfo"))$("feedinfo").textContent="Sumber harga publik Biquote · "+(source==="stream"?"Aliran harga langsung aktif.":"Pembaruan harga otomatis aktif; menunggu aliran harga langsung.");
 }
 async function fallback(){
  if(fallbackBusy||Date.now()-lastStreamTick<5000)return;
  fallbackBusy=true;
  try{
   const results=await Promise.all(symbols.map(async s=>{const r=await fetch("https://biquote.io/api/"+s+"?allowStale=false",{cache:"no-store"});if(!r.ok)throw Error(s+" HTTP "+r.status);return r.json()}));
   results.forEach(t=>paint(t,"fallback"));
   if(Date.now()-lastStreamTick>=5000)status("PEMBARUAN HARGA OTOMATIS",true);
  }catch(e){console.warn("21FX quote fallback:",e);if(Date.now()-lastStreamTick>=5000)status("PERIKSA SUMBER DATA",false);}
  finally{fallbackBusy=false;}
 }
 async function startStream(){
  if(!window.signalR){streamState="GANGGUAN PUSTAKA";status("AUTO QUOTE",false);return;}
  try{
   const conn=new signalR.HubConnectionBuilder().withUrl("https://biquote.io/hubs/tick").withAutomaticReconnect([0,2000,5000,10000,20000]).configureLogging(signalR.LogLevel.Warning).build();
   conn.on("ReceiveTick",t=>{paint(t,"stream");status("ALIRAN HARGA LANGSUNG",true);});
   conn.onreconnecting(()=>{streamState="MENGHUBUNGKAN ULANG";status("MENGHUBUNGKAN ULANG",false);});
   conn.onreconnected(async()=>{try{await conn.invoke("Subscribe",symbols);streamState="CONNECTED";status("ALIRAN HARGA LANGSUNG",true);}catch(e){console.warn(e);}});
   conn.onclose(()=>{streamState="LURING";status("AUTO QUOTE",true);});
   await conn.start();
   await conn.invoke("Subscribe",symbols);
   streamState="CONNECTED";
   // Pull an initial quote through the hub, so first paint does not wait for the next market tick.
   for(const s of symbols){try{const t=await conn.invoke("GetLatestTick",s);paint(t,"stream");}catch(e){console.warn("GetLatestTick",s,e);}}
   status("TICK STREAM",true);
  }catch(e){streamState="OFFLINE";console.warn("21FX SignalR connection:",e);status("AUTO QUOTE",true);}
 }
 startStream();
 fallback();
 setInterval(fallback,2000);
})();