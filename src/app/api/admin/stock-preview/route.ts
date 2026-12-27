import { getActor } from "@/lib/auth/server";
import { getLiveProducts } from "@/lib/catalog";
import { INVENTORY_MAX_BYTES, previewInventoryCsv } from "@/lib/concierge/inventory-preview";
import { configuredStockAge } from "@/lib/concierge/stock-store";
export const dynamic="force-dynamic";
const reply=(data:object,status:number)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
  if(request.headers.get("origin")!==(process.env.POYKEE_TRADE_ORIGIN||new URL(request.url).origin))return reply({error:"Invalid request origin."},403);
  const actor=await getActor();
  if(actor?.role!=="admin")return reply({error:"Administrator required."},403);
  if(Number(request.headers.get("content-length"))>INVENTORY_MAX_BYTES+100000)return reply({error:"File too large."},413);
  try{
    const form=await request.formData(),file=form.get("file");
    if(!(file instanceof File)||file.size>INVENTORY_MAX_BYTES||!file.name.toLowerCase().endsWith(".csv"))return reply({error:"Choose a CSV file under 8 MB."},400);
    const catalog=await getLiveProducts();
    const preview=previewInventoryCsv(await file.text(),catalog,new Date(),configuredStockAge());
    // This endpoint has NO write/insert/upsert or file persistence path.
    return reply({...preview,dryRun:true},200);
  }catch(error){
    const message=error instanceof Error?error.message:"";
    return reply({error:/^CSV (exceeds|headers|parsing)/.test(message)?message:"Unable to preview the registry. Check the catalog and CSV."},400);
  }
}
