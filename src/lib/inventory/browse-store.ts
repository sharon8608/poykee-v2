import "server-only";
import { getAdminSupabase } from "@/lib/supabase";
import { checkedInventoryPage, inventoryFilters } from "./browse-model";
export async function browsePhysicalInventory(f: ReturnType<typeof inventoryFilters>) {
  // getAdminSupabase authenticates and checks the verified admin identity before constructing the privileged client.
  const client = await getAdminSupabase();
  const { data, error } = await client.rpc("poykee_inventory_browse", {
    p_country: f.country, p_query: f.query || null, p_missing: f.missing,
    p_limit: f.limit, p_offset: (f.page - 1) * f.limit,
  });
  if (error) return null;
  return checkedInventoryPage(data);
}
