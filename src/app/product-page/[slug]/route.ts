import {getLegacyWixTarget} from "@/lib/catalog";
import {isPreview} from "@/lib/preview-safety";
export const dynamic="force-dynamic";
export async function GET(request:Request,{params}:{params:Promise<{slug:string}>}){
  try{
    const target=await getLegacyWixTarget((await params).slug);
    if(!target)return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Artwork not found | Poykee</title></head><body style="margin:4rem auto;max-width:36rem;padding:1rem;font:18px system-ui;color:#171717"><h1>Artwork not found</h1><p>This older artwork page could not be matched to the current collection.</p><p><a href="/products">Explore the collection</a> · <a href="/assistant">Find an artwork</a></p></body></html>',{status:404,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}});
    const root=isPreview()?new URL(request.url).origin:"https://poykee.com";
    return Response.redirect(root+"/products/"+encodeURIComponent(target),308);
  }catch{return new Response("Catalogue temporarily unavailable",{status:503,headers:{"Cache-Control":"no-store","Retry-After":"60"}});}
}
