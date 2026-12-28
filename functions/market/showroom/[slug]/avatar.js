import {showroomShareAvatar} from '../../../../pelak-business-share-preview.mjs';
import {pagesRef} from '../../../../pelak-market-public.mjs';
export const onRequest=({request,params})=>pagesRef(request,()=>showroomShareAvatar(params.slug));
