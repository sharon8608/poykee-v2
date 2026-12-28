import type {Product} from "../products";
import {normalize} from "../concierge/search.ts";

export const isPhotoImportHint=(hint:string)=>/^photographie\s+—\s+/iu.test(hint);
const photoType=/\b(photograph\w*|cdv|carte[s]? de visite|cabinet cards?|stereo\w*|daguerre?otypes?|ambrotypes?|panotypes?|ferrotypes?|tintypes?|albumen|albumine|cyanotypes?|autochromes?)\b/;
const methods=[
 /\b(cdv|cartes? de visite)\b/,/\b(cabinet cards?|cartes? cabinet)\b/,
 /\b(stereo\w*|stereoscop\w*)\b/,/\b(daguerre?otypes?)\b/,
 /\b(ambrotypes?)\b/,/\b(panotypes?)\b/,/\b(ferrotypes?|tintypes?)\b/,
 /\b(cyanotypes?)\b/,/\b(autochromes?)\b/,/\b(press photography|photo de presse|press photo)\b/,
 /\b(albumen|albumine|albumin\w*)\b/,/\b(gelatin silver|gelatino argentique|silver gelatin|argentique)\b/
];
const places=[
 /\b(japan\w*|japon\w*|tokyo|yokohama|fuji|nagasa\w*)\b/,/\b(china|chinois\w*|chine|pekin|beijing|shanghai)\b/,
 /\b(egypt\w*|egypte|cairo|caire|luxor|louxor)\b/,/\b(algeri\w*|alger|constantine|el kantara)\b/,
 /\b(tunisi\w*|tunis)\b/,/\b(morocco|maroc|tangier|tanger)\b/,/\b(israel|palestine|jerusalem|bethlehem|bethleem|holy land|terre sainte)\b/,
 /\b(ottoman\w*|turkey|turquie|constantinople|istanbul)\b/,/\b(madagascar|malgache)\b/,
 /\b(chile|chili|chilean|santiago)\b/,/\b(rome|roma|italy|italie|italian\w*|naples|napoli)\b/,
 /\b(paris|parisian\w*)\b/,/\b(london|londres)\b/,/\b(brazil|bresil|brasil)\b/,/\b(india|inde|indian\w*)\b/
];
const themes=[
 /\b(architectur\w*|building\w*|escalier\w*|stair\w*|palais|palace\w*)\b/,
 /\b(militar\w*|soldat\w*|soldier\w*|army|armee|uniform\w*)\b/,
 /\b(opera|ballet|dancer\w*|danse\w*|theater|theatre)\b/,
 /\b(royal\w*|nobility|noble\w*|duchess\w*|duchesse\w*|archduke|archiduc|prince\w*|king|queen|roi|reine)\b/,
 /\b(portrait\w*|effigie)\b/,/\b(street\w*|rue|demonstration|manifestation)\b/,
 /\b(landscape\w*|paysage\w*|mountain\w*|montagne\w*)\b/,/\b(industr\w*|factory|usine\w*)\b/,
 /\b(religieu\w*|religious|church\w*|eglise\w*)\b/,/\b(marine|maritime|ship\w*|bateau\w*)\b/,
 /\b(colonial\w*|colonies)\b/,/\b(nude\w*|nu|nus|nue|nues)\b/
];
const stop=new Set("photographie photographies photographic photography photograph photographs photo photos vintage ancien ancienne anciennes anciens original originale collectionneur collectionneurs recherche recherches vendu vendue achat achats interesse interests interest collection preference generale source historique format grand petit large small print prints tirage tirages card cards c circa vers environ signed signe anonyme anonymous french france tags avec sans pour dans sur par les des une the and from with this that de du la le au aux en un et of in on a x art image images good colors colour coloured couleur couleurs people femme homme women men woman man view views vue vues type types date century siecle year years old new mount mounted carte".split(" "));
function relevantTokens(text:string){
 return [...new Set(normalize(text).split(" ").filter(t=>t.length>=4&&!stop.has(t)&&!/^[0-9]+$/.test(t)))];
}
export function photoMatchScore(work:Product,hint:string):number{
 const title=normalize(work.name),category=normalize(work.collection.join(" ")),body=normalize([work.name,...work.collection,work.description].join(" "));
 // Only photograph categories or clearly photographic titles. A painting or
 // engraving mentioning a photographic source must not enter this segment.
 const nonPhoto=/\b(paintings?|peintures?|drawings?|dessins?|prints?|engravings?|etchings?|gravures?|estampes?|lithographs?)\b/;
 if(!photoType.test(category)&&(!photoType.test(title)||nonPhoto.test(category)))return 0;
 const h=normalize(hint.replace(/^photographie\s+—\s+/iu,""));
 const wantedMethods=methods.filter(rx=>rx.test(h)),wantedPlaces=places.filter(rx=>rx.test(h)),wantedThemes=themes.filter(rx=>rx.test(h));
 // A named process or location is evidence of a specific collecting interest.
 // Require at least one matching process/place when explicitly recorded;
 // do not pretend that any generic photograph satisfies it.
 if(wantedMethods.length&&!wantedMethods.some(rx=>rx.test(body)))return 0;
 if(wantedPlaces.length&&!wantedPlaces.some(rx=>rx.test(body)))return 0;
 const matchedThemes=wantedThemes.filter(rx=>rx.test(body)).length;
 const tokens=relevantTokens(h),titleTokens=new Set(title.split(" ")),bodyTokens=new Set(body.split(" "));
 const titleOverlap=tokens.filter(t=>titleTokens.has(t)).length,bodyOverlap=tokens.filter(t=>bodyTokens.has(t)).length;
 const score=wantedMethods.filter(rx=>rx.test(body)).length*7+wantedPlaces.filter(rx=>rx.test(body)).length*9+matchedThemes*6+titleOverlap*4+Math.min(5,bodyOverlap);
 if(score>0)return score;
 // Only broad, unspecific preferences get a general photography selection.
 return !wantedMethods.length&&!wantedPlaces.length&&!wantedThemes.length&&tokens.length===0?1:0;
}
