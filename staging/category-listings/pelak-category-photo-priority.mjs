const visible=new WeakMap();
const states=doc=>{let m=visible.get(doc);if(!m){m=new Map();visible.set(doc,m);}return m;};
// Prioritize the first actually visible non-vehicle public cover. Sign nearby
// photos immediately; on constrained/small screens bound competing transfers.
export function categoryCoverPriority(media){
 const doc=media.ownerDocument,win=doc.defaultView,m=states(doc);let priority='auto',current=null,watch=null,release=null,settle=null,finished=false;
 function stopWatch(){watch?.disconnect();watch=null;}
 function promote(){priority='high';if(current)current.fetchPriority='high';release?.();stopWatch();}
 function track(){if(finished||settle)return;let resolve;const promise=new Promise(r=>resolve=r);settle=()=>{m.delete(media);settle=null;resolve();};m.set(media,{promise});}
 function begin(entry){if(!entry)return;const b=entry.boundingClientRect;const inView=b.bottom>0&&b.top<win.innerHeight&&b.right>0&&b.left<win.innerWidth;if(inView){promote();track();return;}priority='low';if(typeof win.IntersectionObserver==='function'){watch=new win.IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){promote();track();}},{threshold:0});watch.observe(media);}}
 function use(img){current=img;img.fetchPriority=priority;}
 function wait(){if(priority!=='low'||finished)return;const c=win.navigator?.connection,compact=win.matchMedia?.('(max-width: 480px)').matches,constrained=c?.saveData===true||['slow-2g','2g','3g'].includes(c?.effectiveType);if(!constrained&&!compact)return;
  const active=[...m.entries()].filter(([el])=>el!==media&&el.isConnected).map(([,v])=>v.promise);if(!active.length)return;
  release?.();return new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);if(release===finish)release=null;resolve();};const timer=setTimeout(finish,constrained?1400:900);release=finish;Promise.all(active).then(finish,finish);});}
 function done(){finished=true;settle?.();release?.();stopWatch();current=null;}
 function manual(){promote();settle?.();finished=true;}
 return {begin,use,wait,done,manual,dispose:done};
}
