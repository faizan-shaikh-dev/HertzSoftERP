import { NextResponse } from 'next/server';

// Redirect unauthenticated browser requests away from all application pages.
// API authorization is enforced independently by the Express backend.
export function proxy(request) {
  const token = request.cookies.get('token')?.value;
  const { pathname } = request.nextUrl;

  if (!token) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|login|forgot-password|reset-password|.*\\..*).*)']
};
