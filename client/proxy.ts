import { NextResponse, type NextRequest } from "next/server"

const api = process.env.EASYBILL_API_URL || "http://127.0.0.1:8000"

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  if (pathname === "/" || pathname === "/login") return NextResponse.next()

  const customerToken = request.cookies.get("easybill_customer_session")?.value
  const merchantToken = request.cookies.get("easybill_merchant_session")?.value
  const requiredRole = pathname.startsWith("/merchant") ? "merchant" : pathname.startsWith("/checkout") ? "customer" : null
  const role = requiredRole && (requiredRole === "customer" ? customerToken : merchantToken)
    ? requiredRole
    : customerToken ? "customer" : merchantToken ? "merchant" : null
  const token = role === "customer" ? customerToken : role === "merchant" ? merchantToken : null

  if (role && token) {
    try {
      const endpoint = role === "customer" ? "/auth/customer/me" : "/auth/me"
      const response = await fetch(`${api}${endpoint}`, {
        headers: { cookie: `easybill_${role}_session=${encodeURIComponent(token)}` },
        cache: "no-store",
      })
      if (response.ok) {
        if (requiredRole && role !== requiredRole) {
          return NextResponse.redirect(new URL(role === "customer" ? "/checkout" : "/merchant", request.url))
        }
        return NextResponse.next()
      }
    } catch {
      // Fail closed if the API cannot validate the session.
    }
  }

  const login = new URL("/login", request.url)
  if (requiredRole) login.searchParams.set("role", requiredRole)
  login.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`)
  const redirect = NextResponse.redirect(login)
  if (role === "customer") redirect.cookies.delete("easybill_customer_session")
  if (role === "merchant") redirect.cookies.delete("easybill_merchant_session")
  return redirect
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
}
