import type {MetadataRoute} from "next";
import {isPreview} from "@/lib/preview-safety";
export default function robots():MetadataRoute.Robots{
  if(isPreview())return{rules:{userAgent:"*",disallow:"/"}};
  return{rules:{userAgent:"*",allow:"/",disallow:["/poykee-admin","/account","/api/","/negotiation","/trade/account","/trade/login"]},sitemap:"https://poykee.com/sitemap.xml"};
}
