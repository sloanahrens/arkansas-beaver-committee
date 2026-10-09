/**
 * Reading text back out of a page's HTML, for the assertions that say what a
 * page says. Two tiers make those assertions and they must agree: the gate
 * renders a page function straight to markup, and the integration tier asks a
 * deployment for the same page over HTTP. Both compare against the same
 * strings with the helpers here.
 */

/** The text of every heading at the given level, one per line, entities decoded. */
export function headingText(html: string, level: number): string {
  const matches = html.matchAll(
    new RegExp(`<h${level}[^>]*>(.*?)</h${level}>`, "gs")
  );
  return [...matches].map((match) => decodeEntities(match[1])).join("\n");
}

/** A document's <title>, entities decoded, or "" when it carries none. */
export function titleText(html: string): string {
  const match = new RegExp("<title[^>]*>(.*?)</title>", "s").exec(html);
  return match ? decodeEntities(match[1]) : "";
}

/**
 * Undoes the entities the JSX runtime writes for the characters in a literal,
 * and drops any element nested inside the text being read.
 */
function decodeEntities(text: string): string {
  return text
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}
