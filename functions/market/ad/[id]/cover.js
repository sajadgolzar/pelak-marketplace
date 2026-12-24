import {marketCover,pagesRef} from '../../../../pelak-market-public.mjs';
export const onRequest=({request,params})=>pagesRef(request,()=>{
 const raw=new URL(request.url).searchParams.getAll('photo');
 const index=raw.length===0?0:raw.length===1&&/^[1-8]$/.test(raw[0])?Number(raw[0])-1:-1;
 return marketCover(params.id,undefined,undefined,index,request.method!=='HEAD'&&new URL(request.url).searchParams.get('relay')==='1');
});
