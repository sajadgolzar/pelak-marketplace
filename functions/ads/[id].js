import {vehicleSharedDetail} from '../../pelak-car-share-response.mjs';
export const onRequestGet=({request,params,env})=>vehicleSharedDetail(request,params.id,env?.ASSETS);
