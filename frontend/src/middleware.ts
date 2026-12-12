import { NextResponse, type NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  return NextResponse.redirect(new URL("/chat", request.url));
}

export const config = {
  matcher: ["/calculators/:path*", "/react-challenges/:path*"],
};
