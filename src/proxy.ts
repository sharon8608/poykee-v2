import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {isPreview,previewLocked} from "@/lib/preview-safety";
import { actorFromVerifiedUser } from "@/lib/auth/roles";

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // Customer pages may render a disabled account notice even in locked previews.
  const customer = path === "/account" || path.startsWith("/account/");
  if(customer && (previewLocked() || process.env.POYKEE_CUSTOMER_ACCOUNTS_ENABLED !== "true" || path === "/account/callback")) return NextResponse.next();
  // Preview staging must be approved before any protected route/API can run.
  if(previewLocked())return new NextResponse("Preview is read-only until its separate staging database is configured.",{status:503,headers:{"Cache-Control":"no-store"}});
  if(path.startsWith("/api/")){
    if(isPreview()&&path.startsWith("/api/etsy/"))return NextResponse.json({error:"Marketplace changes are disabled in Preview."},{status:503});
    return NextResponse.next();
  }
  const admin = path.startsWith("/poykee-admin");
  const loginPath = admin ? "/poykee-admin/login" : "/trade/login";
  const homePath = admin ? "/poykee-admin" : "/trade/account";
  const role = admin ? "admin" : "trade";
  const isLogin = path === loginPath;
  let response = NextResponse.next({ request });

  function redirect(pathname: string, denied = false) {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = denied ? "?denied=1" : "";
    const result = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) result.cookies.set(cookie);
    return result;
  }
  if (!customer && !admin && process.env.POYKEE_TRADE_PORTAL_ENABLED !== "true") return redirect("/trade");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return (customer || isLogin) ? response : redirect(loginPath, true);

  try {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    const { data, error } = await supabase.auth.getUser();
    if(customer)return response;
    const actor = error ? null : actorFromVerifiedUser(data.user, {
      adminIds: process.env.POYKEE_ADMIN_USER_IDS,
      adminEmail: process.env.POYKEE_ADMIN_EMAIL,
    });
    if (actor?.role === role) return isLogin ? redirect(homePath) : response;
    if (isLogin) return response;
    return redirect(loginPath, Boolean(data.user));
  } catch {
    return (customer || isLogin) ? response : redirect(loginPath, true);
  }
}
export const config = {
  matcher: ["/poykee-admin/:path*", "/trade/account/:path*", "/trade/login", "/api/:path*", "/account/:path*"],
};
