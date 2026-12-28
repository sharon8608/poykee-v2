// Historic Wix exports store either a complete URL, a wix:image:// URI,
// or a semicolon-delimited list of raw Wix media identifiers. These IDs
// come directly from the exact product row, not from a similar artwork.
const WIX_ID=/^[a-z0-9]{6}_[a-f0-9]{32}~mv2\.(?:jpg|jpeg|png|webp|gif)$/i;
export function catalogImageUrls(value:string|null|undefined,supabaseHost=""):string[]{
  if(!value)return [];
  const raw=value.trim();
  const parts=raw.split(";").map(p=>p.trim()).filter(Boolean);
  const tokens=parts.every(p=>WIX_ID.test(p))?parts:[raw];
  return tokens.flatMap(token=>{
    const wix=token.match(/^wix:image:\/\/v1\/([^/#]+)/);
    const media=wix?.[1]||(WIX_ID.test(token)?token:null);
    const candidate=media?"https://static.wixstatic.com/media/"+media:token;
    try{
      const url=new URL(candidate);
      if(url.protocol!=="https:"||url.username||url.password)return [];
      if(["static.wixstatic.com","i.ebayimg.com","i.etsystatic.com"].includes(url.hostname)||
        (url.hostname===supabaseHost&&url.pathname.startsWith("/storage/v1/object/public/")))return [url.href];
    }catch{/* Keep unavailable or invalid URLs out. */}
    return [];
  });
}
