import type { Product } from "./products";
import { matchesCategory } from "./catalog-filters.ts";

const norm = (s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const theme=(p:Product)=>norm([p.name,...p.collection].join(" "));
const rules = [
  {en:"Landscapes",fr:"Paysages",match:(p:Product)=>matchesCategory(p.collection,"paintings")&&/landscap|paysage|marine|seascape|cityview/.test(theme(p))},
  {en:"Portraits",fr:"Portraits",match:(p:Product)=>matchesCategory(p.collection,"paintings")&&/portrait/.test(theme(p))},
  {en:"Still lifes",fr:"Natures mortes",match:(p:Product)=>matchesCategory(p.collection,"paintings")&&/still life|nature morte|floral/.test(theme(p))},
  {en:"Works on paper",fr:"Œuvres sur papier",match:(p:Product)=>matchesCategory(p.collection,"drawings")},
  {en:"Original prints",fr:"Estampes originales",match:(p:Product)=>matchesCategory(p.collection,"prints")},
  {en:"Photography",fr:"Photographie",match:(p:Product)=>matchesCategory(p.collection,"photography")},
] as const;
const alternatives = [
  {en:"Religious art",fr:"Art religieux",match:(p:Product)=>/religious|religieu|sacred|madonna|christ\b/.test(theme(p))},
  {en:"Animal art",fr:"Art animalier",match:(p:Product)=>/animal|animalier/.test(theme(p))},
  {en:"Jewelry",fr:"Bijoux",match:(p:Product)=>matchesCategory(p.collection,"jewelry")},
] as const;
export function weeklySelection(products:Product[],date=new Date()){
  // Monday 00:00 UTC is a stable weekly boundary across all customers.
  const week=Math.floor((date.getTime()-Date.UTC(2020,0,6))/604800000);
  const eligible=products.filter(p=>p.visible&&p.inventory>0&&p.price>0&&p.imageUrls.length).sort((a,b)=>a.id.localeCompare(b.id));
  const picked=new Set<string>();
  return [...rules,...alternatives].flatMap((rule,i)=>{
    if(picked.size>=6)return [];
    const pool=eligible.filter(p=>rule.match(p)&&!picked.has(p.id));
    if(!pool.length)return [];
    const index=((week+i*17)%pool.length+pool.length)%pool.length,product=pool[index];
    picked.add(product.id);
    return [{product,en:rule.en,fr:rule.fr}];
  });
}
