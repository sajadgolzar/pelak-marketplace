/* The link preview remains server rendered. Only an interactive browser enters the unfiltered feed. */
(()=>{'use strict';const target=document.currentScript?.dataset.shareTarget;
if(!/^\/all\/\?focus=(?:car|ad|shop):[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(target||''))return;
if(document.currentScript?.dataset.shareAuto==="1"||!document.currentScript?.dataset.shareAuto||location.hash==="#share")location.replace(target);
})();
