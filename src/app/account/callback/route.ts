import { NextRequest,NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { customerAccountsEnabled } from "@/lib/auth/customer";
export async function GET(request:NextRequest){
  const url=request.nextUrl;
  const fail=new URL("/account?error=link",url.origin);
  if(!customerAccountsEnabled())return NextResponse.redirect(fail);
  const code=url.searchParams.get("code");
  if(!code||code.length>2048)return NextResponse.redirect(fail);
  try{
    const {error}=await (await createClient()).auth.exchangeCodeForSession(code);
    if(error)return NextResponse.redirect(fail);
    return NextResponse.redirect(new URL(url.searchParams.get("recovery")==="1"?"/account/reset":"/account",url.origin));
  }catch{return NextResponse.redirect(fail);}
}
