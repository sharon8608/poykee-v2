import {unsubscribeAlerts} from "@/lib/alerts/store";
import {validRequestId} from "@/lib/concierge/request-model";
export const dynamic="force-dynamic";
const headers={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none'; form-action 'self'; base-uri 'none'"};
const html=(body:string,status=200)=>new Response("<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>Poykee — email preferences</title><main>"+body+"</main></html>",{status,headers});
export async function GET(request:Request){
 const token=new URL(request.url).searchParams.get("token")||"";
 if(!validRequestId(token))return html("<h1>Invalid link / Lien invalide</h1>",400);
 return html("<h1>Unsubscribe from artwork alerts / Se désabonner des alertes</h1><form method=\"POST\" action=\"/alerts/unsubscribe?token="+token+"\"><button type=\"submit\">Unsubscribe / Se désabonner</button></form>");
}
export async function POST(request:Request){
 const token=new URL(request.url).searchParams.get("token")||"";
 const ok=await unsubscribeAlerts(token);
 return html(ok?"<h1>Unsubscribed / Désabonnement enregistré</h1>":"<h1>Unable to update / Réessayez ultérieurement</h1>",ok?200:503);
}
