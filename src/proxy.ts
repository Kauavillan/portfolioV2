import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // `og/` serves the Open Graph images (must not get a locale prefix).
  matcher: "/((?!api|trpc|_next|_vercel|og/|.*\\..*).*)",
};
