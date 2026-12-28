import {parseCriteria,refineCriteria,searchArtworks,normalize,type Criteria} from "./search.ts";
import type {Product} from "../products";
import {correctedCatalogueFacts,formatDescription} from "../catalog-quality.ts";
import {documentedSizeCm,formatSizeCm,localizeDimensions} from "../dimensions.ts";
export type Lang="en"|"fr";
export type Facts={product_id:string;width_cm:number|null;height_cm:number|null;technique:string|null;artist:string|null;period:string|null;subject:string|null};
export type Artwork={id:string;slug:string;title:string;image:string;price:number;dimensions:string|null;technique:string|null;artist:string|null;period:string|null};
export type Turn={text:string;kind:"welcome"|"search"|"clarify"|"details"|"offer"|"contact"|"unavailable";artworks:Artwork[];count:number;focus:string|null;offerAvailable:boolean;contact:boolean;rephrase?:string};
type Size={width:number;height:number};
const tr=(lang:Lang,en:string,fr:string)=>lang==="fr"?fr:en;
export const MAX_TURNS=8;
export const MAX_MESSAGE=240;
const positive=(n:unknown)=>typeof n==="number"&&Number.isFinite(n)&&n>0&&n<=1000;
const safeText=(v:unknown)=>typeof v==="string"&&v.trim()?v.trim().slice(0,220):null;
export function validateMessages(value:unknown):string[]|null{
  if(!Array.isArray(value)||!value.length||value.length>MAX_TURNS)return null;
  if(value.some(v=>typeof v!=="string"||!v.trim()||v.length>MAX_MESSAGE))return null;
  return value.map(v=>v.trim());
}
const knownSize=(p:Product,f?:Facts)=>f&&positive(f.width_cm)&&positive(f.height_cm)?{first:f.width_cm as number,second:f.height_cm as number}:documentedSizeCm(formatDescription(p.description));
const plain=(p:Product,f:Facts|undefined,lang:Lang):Artwork=>{
 const corrected=correctedCatalogueFacts(p),size=knownSize(p,f);
 return {id:p.id,slug:p.slug,title:localizeDimensions(p.name,lang),image:p.imageUrls[0],price:p.price,
 dimensions:size?formatSizeCm(size,lang):null,
 technique:corrected.holdTechnique?null:safeText(f?.technique),artist:corrected.holdArtist?null:safeText(f?.artist),
 period:corrected.period===undefined?safeText(f?.period):corrected.period};
};
const defaultResult=(text:string,kind:Turn["kind"],additional:Partial<Turn>={}):Turn=>({text,kind,artworks:[],count:0,focus:null,offerAvailable:false,contact:false,...additional});
function classify(text:string){
  const n=normalize(text);
  if(/^(hi|hello|hey|bonjour|salut|bonsoir|merci|thanks|thank you)$/.test(n))return "welcome";
  if(/\b(negotiat\w*|offer|discount|best price|trade price|wholesale|remise|negoci\w*|faire une offre|prix pro|prix de gros|meilleur prix|rabais)\b/.test(n))return "offer";
  if(/\b(shipping|delivery|authenticity|condition|livraison|authenticite|condition|etat|certificate|certificat)\b/.test(n))return "contact";
  if(/\b(dimensions?|size|measurements?|format|width|height|taille|largeur|hauteur|technique|medium|artist|artiste|period|epoque|available|availability|disponible|disponibilite|price|prix)\b/.test(n)
    &&!/(?:under|below|less than|up to|moins de|sous|maximum|under|budget|\d+\s*x\s*\d+)/.test(n))return "details";
  return "search";
}
function extractSize(message:string){
  const regex=/(?:maximum|max(?:\.)?|up to|at most|jusqu['’]?[àa]|au plus|moins de)?\s*(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(cm|inches|inch|in|pouces?|")/i;
  const found=message.match(regex);
  if(!found)return{query:message,size:null as Size|null};
  const a=Number(found[1].replace(",",".")),b=Number(found[2].replace(",",".")),factor=found[3].toLowerCase()==="cm"?1:2.54;
  if(!positive(a*factor)||!positive(b*factor))return{query:message,size:null};
  return{query:message.replace(regex," ").replace(/\b(dimensions?|size|measurements?|format|width|height|taille|largeur|hauteur|max(?:imum)?)\b/gi," ").trim(),size:{width:Math.round(a*factor*100)/100,height:Math.round(b*factor*100)/100}};
}
function tidy(message:string){
 return message.replace(/^(?:new search|nouvelle recherche|start over|recommencer)\s*[:,-]?\s*/i,"").replace(/(?:for my (?:shop|store|gallery)|pour ma (?:boutique|galerie)|s['’]il vous pla[iî]t|please)\b/gi," ").trim();
}
/** The conversation derives all answers from the verified read-only dataset and
 * metadata. No model-generated price, condition, attribution, availability or offer. */
export function converse(args:{messages:string[];focusId:string|null;products:Product[]|null;facts:Facts[];lang:Lang;negotiationEnabled:boolean;verified?:boolean}):Turn{
  const {messages,focusId,products,facts,lang,verified=true}=args,negotiationEnabled=verified&&args.negotiationEnabled,latest=messages.at(-1)||"",kind=classify(latest);
  if(products===null)return defaultResult(tr(lang,"The catalogue is temporarily unavailable. Contact Poykee to ask about your request.","Le catalogue est temporairement indisponible. Contactez Poykee pour votre demande."),"unavailable",{contact:true});
  const eligible=products.filter(p=>p.visible&&p.inventory>0&&p.imageUrls.length>0&&p.price>0);
  const factMap=new Map(facts.map(f=>[f.product_id,f]));
  // User-selected focus is checked against the current eligible stock, never a
  // client-provided title, price or previous stale assistant card.
  const focused=focusId?eligible.find(p=>p.id===focusId):undefined;
  if(kind==="welcome")return defaultResult(tr(lang,"Tell me the subject, artwork type, size or maximum price in USD. I can refine the selection as we talk.","Indiquez-moi le sujet, le type d’œuvre, les dimensions ou le budget maximum en USD. Je peux affiner la sélection au fil de notre conversation."),"welcome");
  if(kind==="contact")return defaultResult(tr(lang,"I cannot establish condition, authenticity or shipping costs from the catalogue alone. Ask Poykee for a verified answer.","Je ne peux pas établir l’état, l’authenticité ou le coût de livraison à partir du seul catalogue. Demandez une réponse vérifiée à Poykee."),"contact",{contact:true,artworks:focused?[plain(focused,factMap.get(focused.id),lang)]:[],focus:focused?.id||null});
  if(kind==="details"){
    if(!focused)return defaultResult(tr(lang,"Choose an artwork from the selection first so I can answer about the correct piece.","Sélectionnez d’abord une œuvre pour que je puisse répondre sur la bonne fiche."),"clarify");
    const artwork=plain(focused,factMap.get(focused.id),lang);
    const missing=tr(lang,"Not documented; ask Poykee to confirm.","Non documenté ; à confirmer auprès de Poykee.");
    const fields=[tr(lang,"Dimensions: ","Dimensions : ")+(artwork.dimensions||missing),tr(lang,"Technique: ","Technique : ")+(artwork.technique||missing),tr(lang,"Artist (catalogue): ","Artiste (catalogue) : ")+(artwork.artist||missing),tr(lang,"Period (catalogue): ","Époque (catalogue) : ")+(artwork.period||missing),tr(lang,"Catalogue price: USD ","Prix catalogue : USD ")+artwork.price.toFixed(2),!verified?tr(lang,"Physical availability must be confirmed by Poykee.","Disponibilité physique à confirmer auprès de Poykee."):""];
    return defaultResult(fields.filter(Boolean).join("\n"),"details",{artworks:[artwork],focus:focused.id,contact:true});
  }
  if(kind==="offer"){
    if(!focused)return defaultResult(tr(lang,"Select a work, or add several artworks to your selection, before requesting an offer.","Sélectionnez une œuvre ou ajoutez-en plusieurs à votre sélection avant de demander une offre."),"offer",{offerAvailable:negotiationEnabled,contact:!negotiationEnabled});
    return defaultResult(negotiationEnabled?tr(lang,"You can submit an offer through the secure negotiation page. The amount is only binding when accepted and recorded there.","Vous pouvez soumettre une offre via la page de négociation sécurisée. Seul le montant accepté et enregistré est valable."):tr(lang,"A special offer requires Poykee’s approval. Add the work to your selection and request a quote.","Une offre spéciale nécessite l’accord de Poykee. Ajoutez l’œuvre à votre sélection et demandez un devis."),"offer",{artworks:[plain(focused,factMap.get(focused.id),lang)],focus:focused.id,offerAvailable:negotiationEnabled,contact:!negotiationEnabled});
  }
  let criteria:Criteria|null=null,size:Size|null=null,issue:string|null=null;
  for(let i=0;i<messages.length;i++){
    const m=messages[i];if(classify(m)!=="search")continue;
    if(/^(?:new search|nouvelle recherche|start over|recommencer)\b/i.test(m)){criteria=null;size=null;}
    const current=extractSize(tidy(m));
    const check:Criteria|null=current.query?criteria?refineCriteria(criteria,current.query):parseCriteria(current.query):null;
    if(check?.issue){if(i===messages.length-1)issue=check.issue;continue;}
    if(check)criteria=check;if(current.size)size=current.size;
  }
  if(issue)return defaultResult(issue,"clarify",{contact:true});
  const hasCriteria=criteria&&(criteria.artType||criteria.subjects.length||criteria.terms.length||criteria.maxPrice!==null);
  if(!hasCriteria&&!size)return defaultResult(tr(lang,"What artwork do you have in mind? You can specify a subject, artist, technique, size or budget.","Quelle œuvre recherchez-vous ? Vous pouvez préciser un sujet, un artiste, une technique, des dimensions ou un budget."),"clarify");
  // Add catalogued artist/period/technique as search text, not guessed attributes.
  const enriched=eligible.map(p=>{const f=factMap.get(p.id),a=plain(p,f,lang);return{...p,description:[p.description,a.artist,a.technique,a.period,correctedCatalogueFacts(p).holdSubject?null:f?.subject].filter(Boolean).join(" ")};});
  const hits=hasCriteria&&criteria?searchArtworks(enriched,criteria):enriched;
  const matches=size?hits.filter(p=>{const f=knownSize(p,factMap.get(p.id));return f&&f.first<=size!.width&&f.second<=size!.height;}):hits;
  if(!matches.length)return defaultResult(verified?tr(lang,"No verified exact match. Try a broader subject or budget, or send Poykee a request. I will not suggest unverified stock.","Aucune correspondance exacte dans le stock vérifié. Essayez un sujet ou un budget plus large, ou envoyez votre demande à Poykee. Je ne proposerai pas de stock non vérifié."):tr(lang,"No exact match in the published catalogue. Try a broader search or ask Poykee directly.","Aucune correspondance exacte dans le catalogue publié. Élargissez votre recherche ou contactez Poykee."),"search",{contact:true});
  const summary=[
    verified?tr(lang,matches.length+" matching verified work"+(matches.length===1?"":"s")+".",matches.length+" œuvre"+(matches.length===1?"":"s")+" du registre vérifié."):tr(lang,matches.length+" matching work"+(matches.length===1?"":"s")+" in the published catalogue. Physical availability is subject to confirmation.",matches.length+" œuvre"+(matches.length===1?"":"s")+" dans le catalogue publié. Disponibilité physique à confirmer."),
    size?tr(lang,"Maximum width × height: ","Largeur × hauteur maximales : ")+formatSizeCm({first:size.width,second:size.height},lang)+".":"",
    tr(lang,"Choose a work for more details, or refine the selection. Prices are in USD before shipping.","Choisissez une œuvre pour plus de détails, ou affinez votre sélection. Les prix sont en USD hors livraison.")
  ].filter(Boolean).join(" ");
  return defaultResult(summary,"search",{artworks:matches.slice(0,6).map(p=>plain(p,factMap.get(p.id),lang)),count:matches.length,offerAvailable:negotiationEnabled,contact:!verified});
}
