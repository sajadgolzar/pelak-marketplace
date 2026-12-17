/* Coarse, first-party Google-referral funnel. No URL, referrer, or form values are transmitted. */
(function(root){
  'use strict';
  function googleVisit(ref,query) {
    try {
      const url=new URL(ref);
      if(url.protocol!=='https:'||!(/^(?:www\.)?google\.(?:com|[a-z]{2}|(?:co|com)\.[a-z]{2})$/i.test(url.hostname)))return false;
      const params=new URLSearchParams(query);
      if(['gclid','gbraid','wbraid','dclid','gad_source'].some(k=>params.has(k)))return false;
      const medium=params.get('utm_medium');
      return !medium||/^(organic|search)$/i.test(medium);
    } catch {return false;}
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={googleVisit};return;}
  if(typeof document==='undefined'||root.pelakSaleFunnel)return;
  const rpc='pelak_record_google_sale_funnel';
  const key='pelak_google_sale_tab_v1';
  let tab,day,recorded=false;
  try {
    day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const current=JSON.parse(sessionStorage.getItem(key)||'null');
    if(current?.day===day&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(current.tab||'')){tab=current.tab;recorded=current.recorded===true;}
    else if(googleVisit(document.referrer,location.search)){
      tab=crypto.randomUUID();sessionStorage.setItem(key,JSON.stringify({day,tab}));
    }
  } catch {return;}
  if(!tab)return;
  const api='https://wzhnkciopeqdbnbknwun.supabase.co/rest/v1/rpc/'+rpc;
  const apiKey='sb_publishable_e-2nFIThVyoQPcNivWiPRg_qZjnVY3d';
  let arrival,tail=Promise.resolve(),sent=0,submitted=false;
  const lookup=()=>typeof user==='undefined'?null:user?.id||null;
  const authenticated=()=>typeof db==='undefined'?null:db;
  function arrive(){
    if(recorded)return Promise.resolve(true);
    if(!arrival)arrival=fetch(api,{method:'POST',keepalive:true,referrerPolicy:'no-referrer',headers:{apikey:apiKey,'Content-Type':'application/json'},body:JSON.stringify({p_tab:tab,p_phase:0})})
      .then(async r=>r.ok&&(await r.json())===true).catch(()=>false)
      .then(ok=>{
        if(!ok)arrival=null;
        else{recorded=true;try{sessionStorage.setItem(key,JSON.stringify({day,tab,recorded:true}));}catch{}}
        return ok;
      });
    return arrival;
  }
  function queue(phase,listing=null) {
    const owner=lookup();
    if(!owner)return;
    tail=tail.then(async()=>{
      if(owner!==lookup()||phase<=sent||submitted)return;
      const client=authenticated();
      if(!client||!await arrive()||owner!==lookup())return;
      const args={p_tab:tab,p_phase:phase};
      if(listing)args.p_listing=listing;
      const result=await client.rpc(rpc,args);
      if(!result.error&&result.data===true){sent=phase;if(phase===5)submitted=true;}
    }).catch(()=>{});
  }
  root.pelakSaleFunnel={
    stage(step) {
      if(!Number.isInteger(step)||step<0||step>4||document.getElementById('editingId')?.value)return;
      if(!document.getElementById('sell')?.classList.contains('pelak-mode-sell')||
          document.getElementById('sellerPanel')?.classList.contains('hidden'))return;
      queue(1+Math.min(step,3));
    },
    submitted(listing) {if(listing)queue(5,listing);}
  };
  void arrive();
  root.pelakSaleFunnel.stage(0);
})(globalThis);
