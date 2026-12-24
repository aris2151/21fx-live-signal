(()=>{
 const KEY="21fx-notification-state-v1";
 const status=document.getElementById("notification-status");
 const button=document.getElementById("enable-notifications");
 const history=document.getElementById("notification-history");
 let ready=false,known=new Map(),busy=false;
 const setStatus=t=>{if(status)status.textContent=t};
 const readState=()=>{try{return JSON.parse(localStorage.getItem(KEY)||"{}")}catch{return {}}};
 const saveState=s=>localStorage.setItem(KEY,JSON.stringify(s));
 const directionLabel=d=>d==="BUY"?"BELI":d==="SELL"?"JUAL":"TUNGGU";
 async function getRegistration(){if(!("serviceWorker"in navigator))throw Error("Peramban ini belum mendukung aplikasi PWA.");return await navigator.serviceWorker.ready}
 function addHistory(title,body){if(!history)return;const row=document.createElement("div");row.className="reasonitem";const left=document.createElement("span");left.textContent=new Date().toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"});const right=document.createElement("b");right.textContent=title+" — "+body;row.append(left,right);history.prepend(row);while(history.children.length>5)history.lastChild.remove()}
 async function notify(symbol,direction,createdAt,analysis){
  const title="21FX · Sinyal "+directionLabel(direction);
  const plan=analysis.trade_plan||{};
  const body=symbol+" · "+(plan.entry_zone?"Entry "+plan.entry_zone:"Setup baru terdeteksi")+(plan.stop_loss?" · SL "+plan.stop_loss:"");
  if(!("Notification"in window)||Notification.permission!=="granted")return;
  try{const reg=await getRegistration();await reg.showNotification(title,{body,icon:"/21fx-logo.jpg",badge:"/21fx-logo.jpg",tag:"21fx-"+symbol,renotify:true,data:{url:"/",symbol,createdAt}})}catch(e){new Notification(title,{body,tag:"21fx-"+symbol})}
  addHistory(title,body);
 }
 async function check(){
  if(busy)return;busy=true;
  try{
   const r=await fetch("/api/market-intelligence",{cache:"no-store"});
   if(!r.ok)throw Error("HTTP "+r.status);
   const data=await r.json(),items=data.analyses||[],state=readState();
   for(const item of items){
    const a=item.analysis||{},direction=a.trade_plan?.direction;
    const stamp=String(item.created_at||"");
    const prior=state[item.symbol];
    const priorDirection=typeof prior==="object"?prior.direction:typeof prior==="string"?prior.split("|").at(-1):null;
    if(!ready){state[item.symbol]={direction,created_at:stamp};continue}
    if((direction==="BUY"||direction==="SELL")&&stamp&&direction!==priorDirection){
      await notify(item.symbol,direction,stamp,a);
    }
    if(stamp)state[item.symbol]={direction,created_at:stamp}
   }
   saveState(state);ready=true;
   if(!("Notification"in window))setStatus("Peramban ini tidak mendukung notifikasi browser.");
   else if(Notification.permission==="granted")setStatus("Notifikasi aktif · memeriksa sinyal baru otomatis");
   else if(Notification.permission==="denied")setStatus("Notifikasi diblokir. Ubah izin situs melalui pengaturan Chrome.");
   else setStatus("Notifikasi belum diaktifkan.");
  }catch(e){setStatus("Belum dapat memeriksa sinyal: "+e.message)}
  finally{busy=false}
 }
 if(button)button.addEventListener("click",async()=>{
  try{
   if(!("Notification"in window)){setStatus("Peramban tidak mendukung notifikasi.");return}
   const permission=await Notification.requestPermission();
   if(permission!=="granted"){setStatus("Izin notifikasi belum diberikan.");return}
   await getRegistration();
   button.textContent="✓ Notifikasi Aktif";
   setStatus("Notifikasi aktif · hanya saat sinyal BELI/JUAL baru muncul.");
   await check();
  }catch(e){setStatus("Gagal mengaktifkan: "+e.message)}
 });
 if("Notification"in window&&Notification.permission==="granted"&&button)button.textContent="✓ Notifikasi Aktif";
 check();setInterval(check,30000);
})();