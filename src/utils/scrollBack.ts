/** After a refresh in the middle of a page, Safari first shows its top and only then goes back to where the visitor was. This
 * script is at the end of each page and goes there before anything is drawn. A page that gets its length later (the words of
 * the Word Editor) is left to the browser. */
export const SCROLL_BACK_SCRIPT = `(function () {
  try {
    var key = "pl-scroll";
    var last = JSON.parse(sessionStorage.getItem(key) || "null");
    var isRefresh = performance.getEntriesByType("navigation")[0].type === "reload";
    var longest = document.documentElement.scrollHeight - innerHeight;
    if (isRefresh && last && last.path === location.pathname && last.y <= longest) scrollTo(0, last.y);
    addEventListener("pagehide", function () {
      sessionStorage.setItem(key, JSON.stringify({ path: location.pathname, y: scrollY }));
    });
  } catch (e) {}
})()`;
