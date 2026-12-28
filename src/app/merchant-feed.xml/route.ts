import {publicMerchantData} from "@/lib/merchant/store";
import {merchantXml} from "@/lib/merchant/feed";
export const dynamic="force-dynamic";
export async function GET(){
 const data=await publicMerchantData();
 if(!data)return new Response("Merchant feed is not enabled.",{status:503,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
 return new Response(merchantXml(data.verified,data.reviewed),{headers:{"Content-Type":"application/xml; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
}
