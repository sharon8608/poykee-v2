import {cronAuthorized,runArtworkAlerts} from "@/lib/alerts/store";
export const dynamic="force-dynamic";
export const maxDuration=120;
export async function GET(request:Request){
 if(!cronAuthorized(request.headers.get("authorization")))return new Response("Unauthorized",{status:401,headers:{"Cache-Control":"no-store"}});
 try{return Response.json(await runArtworkAlerts(),{headers:{"Cache-Control":"no-store"}});}
 catch{return Response.json({status:"unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});}
}
