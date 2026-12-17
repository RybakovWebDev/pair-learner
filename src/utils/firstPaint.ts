import { BAR_COLORS, THEMES } from "@/constants";

// Every visitor gets the same files, so the pages don't know the theme or who is signed in. This script is inside each
// page and runs before the browser draws anything: it puts both on <html>, where the CSS finds them. React then takes over.

/** Where Supabase keeps the session (a long one is split into `.0`, `.1`, ...). */
const projectId = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split(".")[0];
const sessionCookie = `(?:^|; )sb-${projectId}-auth-token(?:\\.0)?=[^;]`;
const themeCookie = `(?:^|; )color-theme=(${THEMES.join("|")})(?:;|$)`;

export const FIRST_PAINT_SCRIPT = `(function () {
  try {
    var html = document.documentElement;
    var theme = (document.cookie.match(new RegExp(${JSON.stringify(themeCookie)})) || [])[1] || "dark";
    html.setAttribute("data-color-theme", theme);
    if (new RegExp(${JSON.stringify(sessionCookie)}).test(document.cookie)) html.setAttribute("data-signed-in", "");
    var isLight = theme === "light" || (theme === "auto" && matchMedia("(prefers-color-scheme: light)").matches);
    var bar = document.createElement("meta");
    bar.name = "theme-color";
    bar.content = isLight ? "${BAR_COLORS.light}" : "${BAR_COLORS.dark}";
    document.head.appendChild(bar);
  } catch (e) {}
})()`;
