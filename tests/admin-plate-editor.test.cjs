const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const plate=require('../pelak-admin-plate-editor.js');
const {detectLocal,convex,pointIn,rectQuad,expand,drawMask,overlaps,area,bilinear}=plate;
function scene(w=850,h=550){
 const data=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<data.length;i+=4){data[i]=34;data[i+1]=39;data[i+2]=49;data[i+3]=255;}
 return{width:w,height:h,data};
}
function fakePlate(im,cx,cy,w,h,ang=0,two=false){
 const ca=Math.cos(ang),sa=Math.sin(ang);
 for(let y=0;y<im.height;y++)for(let x=0;x<im.width;x++){
  const u=(x-cx)*ca+(y-cy)*sa+w/2,v=-(x-cx)*sa+(y-cy)*ca+h/2;
  if(u<0||u>=w||v<0||v>=h)continue;
  const b=u<w*(two?.15:.10);
  const stroke=!b&&(u%Math.max(14,w*.085)<Math.max(4,w*.022))&&(two?(v>h*.17&&v<h*.43||v>h*.55&&v<h*.83):(v>h*.17&&v<h*.80));
  const color=b?[10,91,178]:stroke?[17,20,25]:[229,230,224];
  const i=(y*im.width+x)*4;im.data.set([...color,255],i);
 }
 return [cx,cy];
}
test('quadrilateral geometry and expansion cover all four original corners',()=>{
 const q=[[21,10],[130,31],[118,69],[9,42]];
 assert.ok(convex(q));assert.ok(area(q)>2000);
 assert.ok(q.every(p=>pointIn(expand(q),p)));
 assert.ok(pointIn(q,bilinear(q,.5,.5)));
 assert.ok(!pointIn(q,[0,0]));
 assert.ok(!convex([[0,0],[20,20],[0,20],[20,0]]));
 assert.ok(!convex([[0,0],[0,0],[0,0],[0,0]]));
 assert.ok(overlaps(q,expand(q)));
 assert.ok(!overlaps(q,rectQuad([500,500],[550,550])));
});
test('national and dual-row blue-band plates in one rotated scene',()=>{
 const im=scene();const a=fakePlate(im,240,350,189,39,-.15),b=fakePlate(im,606,238,104,52,.28,true);
 const results=detectLocal(im,{includeUncertain:true});
 assert.ok(results.some(r=>pointIn(r.q,a)),'national plate center');
 assert.ok(results.some(r=>pointIn(r.q,b)),'two-row plate center');
 assert.ok(results.every(r=>convex(r.q)));
});
test('small and edge-adjacent plate candidates do not depend on central image region',()=>{
 const im=scene();const a=fakePlate(im,58,120,105,24,.03),b=fakePlate(im,730,480,100,45,-.20,true);
 const results=detectLocal(im,{includeUncertain:true});
 assert.ok(results.some(r=>pointIn(r.q,a)),'edge-adjacent plate');
 assert.ok(results.some(r=>pointIn(r.q,b)),'small plate');
});
test('plain car-colored image produces no proposal',()=>assert.deepEqual(detectLocal(scene(),{includeUncertain:true}),[]));
test('mask has opaque fill independent of logo availability',()=>{
 const calls=[];const c=new Proxy({globalAlpha:.1,globalCompositeOperation:'multiply'},{get(t,k){if(k in t)return t[k];return(...args)=>calls.push([k,...args]);},set(t,k,v){t[k]=v;calls.push([k,v]);return true;}});
 drawMask(c,[[5,5],[90,8],[82,45],[8,43]],null);
 assert.ok(calls.some(x=>x[0]==='globalAlpha'&&x[1]===1));
 assert.ok(calls.some(x=>x[0]==='globalCompositeOperation'&&x[1]==='source-over'));
 assert.ok(calls.some(x=>x[0]==='fillStyle'&&x[1]==='#0c1118'));
 assert.ok(calls.some(x=>x[0]==='fill'));
});
test('admin save still requires review, verifies upload then replaces only selected photo',()=>{
 const s=fs.readFileSync(path.join(__dirname,'../pelak-admin-plate-editor.js'),'utf8');
 assert.match(s,/if\(saving\|\|!boxes\.length\|\|pointer!==null\|\|taps!==null\|\|scanning\|\|!reviewed\.checked\)return/);
 assert.match(s,/snapshot\.forEach\(q=>drawMask\(exportCtx,q,art\)\)/);
 assert.match(s,/exportCanvas\.toBlob\(resolve,'image\/jpeg',\.84\)/);
 assert.match(s,/upload\(newPath,blob,\{contentType:'image\/jpeg',upsert:false\}\)/);
 assert.ok(s.indexOf('.download(newPath)')<s.indexOf("db.rpc('pelak_admin_replace_listing_photo'"));
 assert.match(s,/p_listing_id:listingId,p_old_path:photoPath,p_new_path:newPath/);
 assert.doesNotMatch(s,/fetch\(|https?:\/\//);
 assert.match(s,/if\(editorClosed\|\|manualVersion!==version\)/);
});
