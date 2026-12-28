// Display-only conversion. Original supplier measurements stay untouched.
// 1 inch is exactly 2.54 cm; never infer missing units or work orientation.
export type DimensionLocale="en"|"fr";
type Unit="cm"|"mm"|"in";
export type SizeCm={first:number;second:number};
type MeasuredPair={start:number;end:number;unit:Unit;cm:SizeCm};
const number=String.raw`\d{1,3}(?:[.,]\d{1,3})?`;
const units=String.raw`(?:centim[eè]t(?:er|re)s?|millim[eè]t(?:er|re)s?|cm|mm|inches|inch|pouces?|in\b|["″])`;
const pair=new RegExp(String.raw`(?<![\d.,])(${number})\s*(${units})?\s*[x×]\s*(${number})\s*(${units})(?![a-zA-Z])`,"gi");
const single=new RegExp(String.raw`(?<![\d.,])(${number})\s*(centim[eè]t(?:er|re)s?|millim[eè]t(?:er|re)s?|cm|mm|inches|inch|pouces?)(?![a-zA-Z])`,"gi");
const toNumber=(s:string)=>Number(s.replace(",","."));
const unit=(s:string):Unit=>/^(?:cm|centim)/i.test(s)?"cm":/^(?:mm|millim)/i.test(s)?"mm":"in";
const cmFactor=(u:Unit)=>u==="in"?2.54:u==="mm"?0.1:1;
const good=(n:number)=>Number.isFinite(n)&&n>0&&n<=1000;
function pairs(text:string):MeasuredPair[]{
 const result:MeasuredPair[]=[];
 for(const m of text.matchAll(pair)){
   const u=unit(m[4]),u1=m[2]?unit(m[2]):u;
   const cm={first:toNumber(m[1])*cmFactor(u1),second:toNumber(m[3])*cmFactor(u)};
   if(good(cm.first)&&good(cm.second))result.push({start:m.index!,end:m.index!+m[0].length,unit:u,cm});
 }
 return result;
}
function same(a:SizeCm,b:SizeCm){
 return Math.abs(a.first-b.first)<=0.35&&Math.abs(a.second-b.second)<=0.35;
}
const alternative=(gap:string)=>/^\s*(?:\/|\(|=|,|\n)\s*$/.test(gap)&&gap.length>0;
function fmt(n:number,lang:DimensionLocale){return (Math.round(n*100)/100).toLocaleString(lang==="fr"?"fr-FR":"en-US",{maximumFractionDigits:2,useGrouping:false});}
export function formatSizeCm(s:SizeCm,lang:DimensionLocale){
 const factor=lang==="fr"?1:1/2.54;
 return fmt(s.first*factor,lang)+" × "+fmt(s.second*factor,lang)+(lang==="fr"?" cm":" in");
}
// Only provide a size for filtering when all recorded pairs agree; different
// frame, sheet, image, or conflicting source measurements need human review.
export function documentedSizeCm(text:string):SizeCm|null{
 const found=pairs(text);
 if(!found.length)return null;
 const preferred=found.find(x=>x.unit==="cm")||found.find(x=>x.unit==="mm")||found[0];
 return found.every(x=>same(x.cm,preferred.cm))?preferred.cm:null;
}
export function localizeDimensions(text:string,lang:DimensionLocale){
 const found=pairs(text);
 const singleValues=(s:string)=>s.replace(single,(whole,num:string,u:string)=>{
   const v=toNumber(num)*cmFactor(unit(u));
   if(!good(v))return whole;
   return fmt(v*(lang==="fr"?1:1/2.54),lang)+(lang==="fr"?" cm":" in");
 });
 let result="",cursor=0;
 for(let i=0;i<found.length;i++){
   const a=found[i],b=found[i+1];
   result+=singleValues(text.slice(cursor,a.start));
   if(b&&a.unit!==b.unit&&alternative(text.slice(a.end,b.start))&&same(a.cm,b.cm)){
     const chosen=a.unit==="cm"?a:b.unit==="cm"?b:a.unit==="mm"?a:b;
     result+=formatSizeCm(chosen.cm,lang);
     cursor=b.end;
     if(text.slice(a.end,b.start).includes("(")&&text[cursor]===")")cursor++;
     i++;
   }else{result+=formatSizeCm(a.cm,lang);cursor=a.end;}
 }
 return result+singleValues(text.slice(cursor));
}
