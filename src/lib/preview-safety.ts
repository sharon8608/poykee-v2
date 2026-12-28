// Vercel preview must never inherit permission to mutate the real shop just
// because its environment variables happen to be shared with Production.
// Keep this guard server-side. No credentials belong in the repository.
type Env = Record<string,string|undefined>;
export function isPreview(env:Env=process.env):boolean {
  return env.VERCEL_ENV==="preview" || ["phase7-preview","phase8-design-account","phase9-brand-banner","phase10-gallery-white","phase10-multichannel","phase11-mac-inventory","phase12-gallery-concierge"].includes(env.VERCEL_GIT_COMMIT_REF||"") ||
    (env.VERCEL==="1" && env.VERCEL_ENV!=="production");
}
export function previewLocked(env:Env=process.env):boolean {
  if(!isPreview(env))return false;
  if(env.POYKEE_PREVIEW_STAGING_APPROVED!=="true")return true;
  const actual=env.NEXT_PUBLIC_SUPABASE_URL,expected=env.POYKEE_PREVIEW_SUPABASE_URL;
  if(!actual||!expected)return true;
  try{
    const a=new URL(actual),b=new URL(expected);
    // Explicitly match the independently chosen test project's URL. An admin
    // must still verify both database keys belong to that project, not live.
    return [a,b].some(url=>url.protocol!=="https:"||url.username||url.password||url.pathname!=="/"||url.search||url.hash)
      ||a.origin!==b.origin;
  }catch{return true;}
}
