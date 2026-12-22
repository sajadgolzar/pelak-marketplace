export function bindNearEnd(button, load, {observe=globalThis.IntersectionObserver,rootMargin='0px 0px 600px 0px'}={}) {
 let busy=false, more=false, retry=false, closed=false, generation=0, observer;
 const paint=()=>{button.disabled=busy;button.hidden=!(more||retry||busy);button.textContent=retry?'تلاش دوباره':'آگهی‌های بیشتر';};
 function arm(){observer?.disconnect();if(!closed&&more&&!busy&&!retry)observer?.observe(button);}
 async function run(){if(closed||busy||(!more&&!retry))return;const seq=generation;busy=true;retry=false;paint();arm();
  try{const result=await load();if(closed||seq!==generation)return;more=result===true;}
  catch{if(closed||seq!==generation)return;retry=true;}
  finally{if(!closed&&seq===generation){busy=false;paint();arm();}}
 }
 const click=()=>{void run();};button.addEventListener('click',click);
 if(typeof observe==='function')observer=new observe(items=>{if(items.some(x=>x.target===button&&x.isIntersecting))void run();},{rootMargin});
 paint();return Object.freeze({reset(initial=true){if(closed)return;++generation;busy=false;retry=false;more=initial===true;paint();arm();},start:run,close(){closed=true;++generation;observer?.disconnect();button.removeEventListener('click',click);}});
}
