// Draft adapter for the existing Supabase service role, never browser/admin client.
export function makeServiceAdapter(db){
 const rpc=async(name,args)=>{const r=await db.rpc(name,args);if(r.error)throw Error('private thumbnail operation unavailable');return r.data};
 const args=q=>({p_kind:q.kind,p_listing_id:q.id,p_slot:q.slot,p_width:q.width});
 return {
 resolve:async q=>(await rpc('pelak_card_thumb_resolve_v1',args(q)))?.[0]||null,
 candidates:limit=>rpc('pelak_card_thumb_candidates_v1',{p_limit:limit}),
 claim:(q,path,token)=>rpc('pelak_card_thumb_claim_v1',{...args(q),p_path:path,p_token:token}),
 release:(path,token)=>rpc('pelak_card_thumb_release_v1',{p_path:path,p_token:token}),
 defer:(path,token)=>rpc('pelak_card_thumb_defer_v1',{p_path:path,p_token:token}),
 listStale:(path,limit)=>rpc('pelak_card_thumb_stale_v1',{p_path:path,p_limit:limit}),
 download:async(bucket,path,limit)=>{const r=await db.storage.from(bucket).download(path);if(r.error||!r.data||r.data.size>limit)throw Error('bounded media unavailable');return new Uint8Array(await r.data.arrayBuffer())},
 upload:async(bucket,path,bytes,options)=>{if(bucket!=='pelak-card-thumbs'||options.upsert!==false)throw Error('invalid private output');const r=await db.storage.from(bucket).upload(path,bytes,options);if(r.error)throw Error('private thumbnail upload failed')},
 remove:async(bucket,paths)=>{if(bucket!=='pelak-card-thumbs'||paths.length!==1)throw Error('invalid cleanup');const r=await db.storage.from(bucket).remove(paths);if(r.error)throw Error('private thumbnail cleanup failed')},
 reserveRead:width=>rpc('pelak_card_thumb_reserve_read_v1',{p_width:width}),
 pruneBookkeeping:()=>rpc('pelak_card_thumb_prune_bookkeeping_v1',{}),
 maintenanceAuthorized:async token=>(await rpc('pelak_media_cleanup_authorized',{p_token:token}))===true
 }
}
