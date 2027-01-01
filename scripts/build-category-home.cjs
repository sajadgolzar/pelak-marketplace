/* Same public entry and exact esbuild settings as the standalone category bundle.
   Homepage HTML already provides the canonical public-card core synchronously;
   omit only this one side-effect import from the smaller homepage bundle. */
const {build}=require(process.env.PELAK_ESBUILD_MODULE||'esbuild');
const assert=require('node:assert/strict');
(async()=>{
 let omitted=0;
 const result=await build({
  entryPoints:['staging/category-listings/public-bundle-entry.mjs'],
  bundle:true,minify:true,format:'iife',metafile:true,
  outfile:process.argv[2]||'pelak-category-home.js',
  plugins:[{name:'home-inline-card-core',setup(b){
   b.onResolve({filter:/pelak-public-card-core\.js$/},args=>{
    assert.ok(args.importer.endsWith('/staging/category-listings/pelak-category-card.mjs')&&args.path==='../../pelak-public-card-core.js','unexpected core import');
    omitted++;return {path:'inline-core',namespace:'pelak-home-inline',sideEffects:false};
   });
   b.onLoad({filter:/.*/,namespace:'pelak-home-inline'},()=>({contents:'',loader:'js'}));
  }}]
 });
 assert.equal(omitted,1,'canonical inline-core import must be omitted exactly once');
 assert.ok(!Object.keys(result.metafile.inputs).some(k=>k.endsWith('pelak-public-card-core.js')),'core must not be duplicated');
})();
