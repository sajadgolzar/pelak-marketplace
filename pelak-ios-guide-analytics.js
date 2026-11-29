/* Public iOS guide tracking; no account or identifying device data. */
(()=>{
 const ios=/iPhone|iPod|iPad/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 if(!ios)return;
 const key='pelak_growth_browser_v1';
 let visitor;
 try{
  visitor=localStorage.getItem(key);
  if(!visitor||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(visitor)){visitor=crypto.randomUUID();localStorage.setItem(key,visitor);}
 }catch(_){return;}
 let sent=false,pending=false;
 async function track(){
  if(sent||pending)return;pending=true;
  try{
   const r=await fetch('https://wzhnkciopeqdbnbknwun.supabase.co/rest/v1/rpc/pelak_growth_record',{method:'POST',headers:{apikey:'sb_publishable_e-2nFIThVyoQPcNivWiPRg_qZjnVY3d','Content-Type':'application/json'},body:JSON.stringify({p_event:'ios_guide',p_visitor:visitor}),keepalive:true});
   if(r.ok)sent=true;
  }catch(_){}finally{pending=false;}
 }
 window.pelakTrackStandaloneIosGuide=track;
 if(document.getElementById('pelakIosGuidePage'))void track();
})();
