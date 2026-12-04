import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export default clerkMiddleware(async (auth, request) => {
  const { pathname } = new URL(request.url);

  // Allow public access to landing page and auth pages
  if (pathname === "/") {
    // No Clerk session cookie -> anonymous visitor: serve the standalone
    // landing (self-contained HTML in public/) without a Clerk handshake.
    if (!request.cookies.has("__session")) {
      return NextResponse.rewrite(new URL("/landing-prototype.html", request.url));
    }
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.rewrite(new URL("/landing-prototype.html", request.url));
    }
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // Legal pages are public (Terms of Service and Privacy Policy, both languages).
  if (
    pathname === "/terms" ||
    pathname === "/privacy" ||
    pathname.startsWith("/en/terms") ||
    pathname.startsWith("/en/privacy")
  ) {
    return;
  }

  // Auth pages, plus the OAuth return leg. /sso-callback must stay public:
  // Clerk lands there before a session exists, so protecting it would bounce
  // the user back to sign-in and never complete the handshake.
  if (
    pathname.startsWith("/sign-in") ||
    pathname.startsWith("/sign-up") ||
    pathname.startsWith("/sso-callback")
  ) {
    return;
  }

  // API routes check the session themselves (lib/server/http.ts) so they
  // can answer 401 JSON instead of an HTML redirect.
  if (pathname.startsWith("/api/")) {
    return;
  }

  // Protect all other routes (dashboard, library, analytics, sessions, etc.)
  await auth.protect();
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for Clerk's auto-proxy path
    "/__clerk/:path*",
    "/(api|trpc)(.*)",
  ],
};
