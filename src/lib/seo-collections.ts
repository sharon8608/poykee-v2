import type {Product} from "./products";
import {documentedSizeCm} from "./dimensions.ts";

type Copy={title:string;description:string;guide:string};
type Kind="landscape"|"portrait"|"still-life"|"religious"|"drawing"|"print"|"photo"|"french"|"budget"|"trade"|"small"|"budget200"|"19th";
type Collection={slug:string;kind:Kind;en:Copy;fr:Copy;related:string[]};
export const seoCollections:Collection[]=[
 {slug:"antique-landscape-paintings",kind:"landscape",
 en:{title:"Antique & Vintage Landscape Paintings",description:"Explore original landscape paintings, rural scenes, seascapes, mountain views and village streets from the Poykee catalogue.",guide:"For a quiet interior, look for tonal landscapes and small village views; a larger coastal or mountain painting works well above a mantel or console. Compare the recorded dimensions, support and condition on the individual artwork page, and preview the painting against your own wall before requesting a shipping quote."},
 fr:{title:"Peintures de paysages anciennes et vintage",description:"Découvrez des peintures de paysages, scènes rurales, marines, montagnes et rues de villages du catalogue Poykee.",guide:"Pour un intérieur calme, privilégiez les petits paysages aux tons doux et les vues de villages. Consultez les dimensions, le support et l’état de chaque œuvre, puis essayez la mise en situation sur votre mur avant de demander un devis de livraison."},
 related:["french-landscapes-and-village-scenes","antique-art-under-400","antique-portrait-paintings"]},
 {slug:"antique-portrait-paintings",kind:"portrait",
 en:{title:"Antique & Vintage Portrait Paintings",description:"Find antique and vintage painted portraits, figure studies and expressive faces for collectors and distinctive interiors.",guide:"A portrait can anchor a gallery wall, a reading room or a single narrow wall. Compare the sitter, scale and period in the catalogue; a signature or possible artist attribution is not necessarily a confirmed identification. If you require an unsigned work, a particular school or a certain size, ask our art finder for a tailored selection."},
 fr:{title:"Portraits peints anciens et vintage",description:"Retrouvez des portraits peints anciens, études de personnages et visages expressifs pour votre collection ou votre décoration.",guide:"Un portrait peut structurer un mur de tableaux ou une bibliothèque. Comparez les dimensions, l’époque et l’état de la fiche. Une signature ou une attribution possible n’est pas forcément une identification confirmée. Demandez une sélection adaptée à votre recherche."},
 related:["antique-drawings","antique-still-life-paintings","antique-art-under-400"]},
 {slug:"antique-still-life-paintings",kind:"still-life",
 en:{title:"Antique & Vintage Still Life Paintings",description:"Browse floral still lifes, fruit paintings, vases and intimate arrangements listed in Poykee’s art catalogue.",guide:"Floral and fruit compositions suit kitchens, dining rooms and layered gallery walls. Consider the palette, the shape of the painting and whether the dimensions include a frame. Ask for an additional detail photograph or condition description when surface wear or restoration matters to your purchase."},
 fr:{title:"Natures mortes anciennes et vintage",description:"Découvrez des natures mortes, bouquets, fruits, vases et compositions intimistes du catalogue Poykee.",guide:"Les compositions florales et fruitières conviennent aux cuisines, salles à manger et murs de tableaux. Regardez les couleurs, le format et la présence éventuelle d’un cadre. Demandez des photographies supplémentaires si l’état de surface est important pour votre achat."},
 related:["antique-landscape-paintings","antique-art-under-400","art-for-interior-designers-and-dealers"]},
 {slug:"antique-religious-art",kind:"religious",
 en:{title:"Antique Religious Art, Paintings & Drawings",description:"Explore catalogued devotional subjects, biblical scenes, Madonna and Child works, saints, drawings and religious prints.",guide:"Search by subject rather than assuming every religious work depicts the same tradition. Original drawings, paintings and historic prints have different techniques and physical characteristics. Check the individual listing for attribution and medium, and ask Poykee for help finding a specific biblical scene or devotional subject."},
 fr:{title:"Art religieux ancien, peintures et dessins",description:"Découvrez des œuvres de dévotion, scènes bibliques, Vierges à l’Enfant, saints, dessins et estampes religieuses.",guide:"Recherchez un sujet précis plutôt que de supposer que toutes les œuvres religieuses appartiennent à la même tradition. Peintures, dessins et estampes ont des techniques distinctes. Consultez l’attribution et le support de la fiche et demandez à Poykee un sujet biblique ou dévotionnel précis."},
 related:["antique-drawings","antique-etchings-engravings","antique-art-under-400"]},
 {slug:"antique-drawings",kind:"drawing",
 en:{title:"Antique Drawings & Works on Paper",description:"Shop a selection of antique pencil, charcoal, ink, pastel and watercolor works listed in the Poykee collection.",guide:"Works on paper offer a wide range of styles and small formats, from figure studies to rural sketches. Examine the description for creases, stains, mounting and paper condition. Use the recorded centimeters or ask for measurements to fit a frame; choose glazing and framing separately according to the medium."},
 fr:{title:"Dessins anciens et œuvres sur papier",description:"Explorez les dessins au crayon, fusain, encre, pastel et aquarelles anciennes du catalogue Poykee.",guide:"Les œuvres sur papier offrent de nombreux styles et petits formats, des études de personnages aux croquis ruraux. Consultez l’état du papier, les plis, les taches et le montage. Vérifiez les dimensions si vous souhaitez utiliser un cadre existant."},
 related:["antique-etchings-engravings","antique-portrait-paintings","antique-art-under-400"]},
 {slug:"antique-etchings-engravings",kind:"print",
 en:{title:"Antique Etchings, Engravings & Art Prints",description:"Find historic engravings, etchings, lithographs and other catalogued antique prints with varied subjects and formats.",guide:"For printed works, distinguish the named artist or designer from the engraver and the date of the impression. Check whether the measurements refer to the sheet or image. Ask for a closer view of inscriptions, margins or a plate mark when the distinction matters."},
 fr:{title:"Estampes, eaux-fortes et gravures anciennes",description:"Retrouvez gravures, eaux-fortes, lithographies et autres estampes anciennes, dans des sujets et formats variés.",guide:"Pour les estampes, distinguez l’artiste du graveur et la date du tirage. Vérifiez si les dimensions indiquées correspondent à la feuille ou à l’image. Demandez une vue des inscriptions, des marges ou de la marque de plaque si nécessaire."},
 related:["antique-drawings","antique-religious-art","vintage-photography"]},
 {slug:"vintage-photography",kind:"photo",
 en:{title:"Antique & Vintage Photography",description:"Explore historic photographic prints, portraits, cartes de visite, cabinet cards, stereoviews and documentary photographs.",guide:"Collect by process, subject, photographer or location. Albumen prints, cabinet cards and later silver prints differ in format and condition; use the individual listing to check inscriptions, mount size and photographic process. Request a view of the reverse if a studio mark or date matters."},
 fr:{title:"Photographies anciennes et vintage",description:"Découvrez des tirages photographiques historiques, portraits, cartes de visite, cabinets, vues stéréoscopiques et photographies documentaires.",guide:"Collectionnez par procédé, sujet, photographe ou lieu. Les tirages albuminés, cartes de cabinet et tirages argentiques diffèrent par leur format et leur état. Demandez une vue du verso si une marque d’atelier ou une date vous intéresse."},
 related:["antique-etchings-engravings","french-landscapes-and-village-scenes","art-for-interior-designers-and-dealers"]},
 {slug:"french-landscapes-and-village-scenes",kind:"french",
 en:{title:"French Landscapes & Village Scenes",description:"Discover paintings and drawings whose catalogue titles identify places in France, including towns, countryside and regional landscapes.",guide:"A village street, a coastal view or a French city scene can bring a sense of place to an interior. These works are selected using the documented subject or location, not assumed artist nationality. Ask the Poykee concierge about a particular region, period or format."},
 fr:{title:"Paysages et scènes de villages français",description:"Découvrez des peintures et dessins dont les titres identifient des lieux de France, villages, villes et paysages régionaux.",guide:"Une rue de village, une côte ou une vue de ville française apporte un sentiment de lieu. Cette sélection repose sur le sujet ou le lieu indiqué au catalogue, et non sur une nationalité supposée de l’artiste. Interrogez notre assistant sur une région, une époque ou un format."},
 related:["antique-landscape-paintings","antique-drawings","antique-art-under-400"]},
 {slug:"antique-art-under-400",kind:"budget",
 en:{title:"Antique & Vintage Art Under $400",description:"Browse paintings, drawings, prints and photographs with a currently listed price below 400 US dollars, before shipping.",guide:"Start with a budget for the artwork, then consider shipping and any framing expenses separately. Small original drawings, prints and paintings can be combined into a personal gallery wall. The art finder can narrow a selection further by subject or dimensions. Listed prices and physical availability are subject to confirmation."},
 fr:{title:"Art ancien et vintage à moins de 400 USD",description:"Parcourez les peintures, dessins, estampes et photographies dont le prix affiché est inférieur à 400 dollars américains, hors livraison.",guide:"Fixez d’abord le budget de l’œuvre, puis considérez la livraison et l’encadrement séparément. Les petits formats permettent de composer un mur personnel. L’assistant peut affiner les recherches selon le sujet ou les dimensions. Le prix et la disponibilité physique restent à confirmer."},
 related:["antique-drawings","antique-landscape-paintings","art-for-interior-designers-and-dealers"]},
 {slug:"art-for-interior-designers-and-dealers",kind:"trade",
 en:{title:"Antique Art for Interior Designers & Art Dealers",description:"Source individual antique and vintage artworks for design projects, galleries, antique shops and resale. Request a professional art selection from Poykee.",guide:"Tell Poykee your preferred subjects, sizes, budget range, quantity and delivery destination. Build a selection from the catalogue or ask the art finder for a tailored group of works, then request a trade quote. Prices, physical availability, packing and delivery are confirmed individually. Professional bank transfer may be requested; no minimum quantity or discount is promised without a quote."},
 fr:{title:"Art ancien pour décorateurs et marchands professionnels",description:"Sélectionnez des œuvres anciennes et vintage pour vos projets de décoration, galeries, boutiques et revente. Demandez une sélection professionnelle à Poykee.",guide:"Communiquez vos sujets, formats, tarifs souhaités, quantités et destination. Constituez une sélection ou sollicitez l’assistant, puis demandez un devis professionnel. Les prix, la disponibilité physique, l’emballage et la livraison sont confirmés individuellement. Le paiement par virement peut être demandé, sans remise ou minimum promis d’avance."},
 related:["antique-art-under-400","antique-landscape-paintings","antique-still-life-paintings"]},
 {slug:"small-antique-art-and-gallery-wall",kind:"small",
 en:{title:"Small Antique Art for Gallery Walls",description:"Find antique and vintage artworks with documented measurements of 10 inches or less on the longest side, for intimate spaces and gallery walls.",guide:"Use the listed measurements to plan a group of small portraits, landscapes and works on paper. Compare the longest side and keep room for any future frame. Dimensions describe the recorded artwork or support, not necessarily the final framed size. Try the room preview or ask for a curated selection."},
 fr:{title:"Petites œuvres anciennes et murs de tableaux",description:"Retrouvez les œuvres anciennes et vintage avec des dimensions documentées de 25,4 cm maximum sur le côté le plus long.",guide:"Composez un mur de petits portraits, paysages et œuvres sur papier. Comparez le côté le plus long et prévoyez la place d’un éventuel cadre. Les dimensions indiquées ne correspondent pas nécessairement au format encadré. Essayez la mise en situation ou demandez une sélection."},
 related:["antique-drawings","antique-art-under-200","art-for-interior-designers-and-dealers"]},
 {slug:"antique-art-under-200",kind:"budget200",
 en:{title:"Original Antique & Vintage Art Under $200",description:"Shop the Poykee selection of listed paintings, drawings, prints and photographs priced below $200 USD, before shipping.",guide:"Start with a single artwork or combine small pieces for a gallery wall. Compare size, medium and condition before purchasing. Designers and dealers can collect a group of works using the selection button and ask for a single trade quote. Prices and physical availability remain subject to confirmation."},
 fr:{title:"Art ancien et vintage à moins de 200 USD",description:"Retrouvez peintures, dessins, estampes et photographies dont le prix catalogue est inférieur à 200 dollars américains, hors livraison.",guide:"Choisissez une œuvre ou réunissez plusieurs petits formats. Comparez les dimensions, la technique et l’état avant l’achat. Les décorateurs et marchands peuvent constituer une sélection et demander un devis groupé. Les prix et la disponibilité physique sont à confirmer."},
 related:["antique-art-under-400","small-antique-art-and-gallery-wall","art-for-interior-designers-and-dealers"]},
 {slug:"19th-century-paintings",kind:"19th",
 en:{title:"19th Century Antique Paintings",description:"Explore paintings classified in the 19th century in the Poykee catalogue, including landscapes, portraits and still lifes.",guide:"Look for a documented date, signature or period description on each listing. A catalogue period is not a certificate of authenticity; ask for photographs of the reverse and signature or more detail on the attribution. Use the concierge to refine by subject or budget."},
 fr:{title:"Peintures anciennes du XIXe siècle",description:"Découvrez les peintures classées au XIXe siècle dans le catalogue Poykee : paysages, portraits et natures mortes.",guide:"Consultez la date, la signature et l’époque documentées sur la fiche. Une période de catalogue n’est pas un certificat d’authenticité ; demandez une photographie du verso ou de la signature et des précisions sur l’attribution si nécessaire."},
 related:["antique-landscape-paintings","antique-portrait-paintings","antique-still-life-paintings"]}
];
const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export function collectionMatching(p:Product,kind:Kind){
 if(!p.visible||p.inventory<=0||!p.imageUrls.length)return false;
 const title=norm(p.name),cats=norm(p.collection.join(" ")),desc=norm(p.description);
 const photo=/\b(?:photo(?:graph(?:y|s)?)?|photographies?|cdv|cabinet cards?|stereoviews?|daguerreotype|albumen)\b/.test(title+" "+cats)||/^(?:gelatin silver print|albumen|photograph)/.test(desc);
 const print=!photo&&(/\b(?:prints?|etchings?|engravings?|lithograph(?:y|s)?|woodcuts?|aquatints?|gravures?|estampes?|chromo(?:lithograph)?)\b/.test(title+" "+cats)||/^(?:engraving|etching|lithograph)/.test(desc));
 const drawing=!photo&&!print&&(/\b(?:drawings?|watercolou?rs?|pastels?|gouache|pencil|charcoal|dessins?|aquarelles?|ink drawing)\b/.test(title+" "+cats)||/^(?:pencil|watercolou?r|gouache|charcoal|pastel|ink|chalk)\b/.test(desc));
 // An explicitly documented oil painting takes precedence over an accidental
 // drawing category, but a pencil or pastel work isn't promoted as oil.
 const painting=!photo&&!print&& !/^(?:pencil|charcoal|pastel|watercolou?r|ink)\b/.test(desc)&&(/\b(?:oil paintings?|paintings?|peintures?)\b/.test(title+" "+cats)||/^oil on\b/.test(desc))&&(!drawing||/^oil on\b/.test(desc));
 const visual=painting||drawing||print||photo;
 const landscape=/\b(?:landscapes?|seascapes?|cityviews?|cityscapes?|towns?|villages?|rural|countryside|mountain|forest|marine|street|paysage)\b/.test(title);
 const portrait=/\b(?:portraits?|self portrait|sitter|bust|figure study)\b/.test(title);
 const still=/\b(?:still life|still lifes|nature morte|bouquets?|flowers?|floral|fruit|vases?)\b/.test(title)&&!landscape&&!portrait;
 const religious=/\b(?:religio(?:us|n)|biblical|bible|sacred|devotional|madonna|virgin|jesus|christ|crucifixion|nativity|holy family|apostle|ecce homo|priest|pope|adoration|resurrection|vierge)\b/.test(title)||p.collection.some(c=>/^(religion|religious)$/i.test(c.trim()))||(!landscape&&/\bsaints?\b/.test(title)&&/religion|religious/.test(cats));
 switch(kind){
 case "landscape":return painting&&landscape;
 case "portrait":return painting&&portrait;
 case "still-life":return painting&&still;
 case "religious":return visual&&religious;
 case "drawing":return drawing&&!painting;
 case "print":return print;
 case "photo":return photo;
 case "french":return (painting||drawing)&&landscape&&/\b(?:france|french|paris|lyon|provence|normandy|normandie|brittany|bretagne|marseille|bordeaux|cannes|alsace|dordogne|auvergne|bourgogne|burgundy|touraine|savoie|savoy|montmartre|loire|seine|toulouse|avignon|saint tropez|camargue)\b/.test(title);
 case "budget":return visual&&Number.isFinite(p.price)&&p.price>0&&p.price<400;
 case "trade":return visual&&Number.isFinite(p.price)&&p.price>0;
 case "budget200":return visual&&Number.isFinite(p.price)&&p.price>0&&p.price<200;
 case "small":{const size=documentedSizeCm(p.description);return visual&&!!size&&Math.max(size.first,size.second)<=25.4;}
 case "19th":return painting&&p.collection.some(c=>/^19th(?: century)? Paintings$/i.test(c.trim()))&&!/\b20th century\b/.test(title);
 }
}
export function selectCollection(products:Product[],kind:Kind){
  return products.filter(p=>collectionMatching(p,kind)).sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}
export function collectionBySlug(slug:string){return seoCollections.find(c=>c.slug===slug);}
