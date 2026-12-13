import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";
import { homePathForRole } from "@/lib/roles";

const { auth } = NextAuth(authConfig);

export default auth((request) => {
  const { nextUrl } = request;
  const user = request.auth?.user;

  if (nextUrl.pathname === "/login") {
    if (user) {
      return NextResponse.redirect(new URL(homePathForRole(user.role), nextUrl));
    }
    return NextResponse.next();
  }

  if (!user) {
    return NextResponse.redirect(new URL("/login", nextUrl));
  }

  if (nextUrl.pathname.startsWith("/admin") && user.role !== "ADMIN") {
    return NextResponse.redirect(new URL("/dashboard", nextUrl));
  }

  if (nextUrl.pathname.startsWith("/dashboard") && user.role !== "CLIENT") {
    return NextResponse.redirect(new URL("/admin", nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/login", "/post-login", "/admin/:path*", "/dashboard/:path*"],
};
