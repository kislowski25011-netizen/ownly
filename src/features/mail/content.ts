const BLOCKS = new Set(
  "address article blockquote br center div dl dt dd footer h1 h2 h3 h4 h5 h6 header hr li ol p section table tr ul".split(
    " ",
  ),
);
const HIDDEN = new Set(["head", "script", "style", "title", "noscript", "template", "svg"]);
const ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  euro: "€",
  pound: "£",
  auml: "ä",
  ouml: "ö",
  uuml: "ü",
  Auml: "Ä",
  Ouml: "Ö",
  Uuml: "Ü",
  szlig: "ß",
  ndash: "–",
  mdash: "—",
  times: "×",
  middot: "·",
  shy: "",
  zwnj: "",
};
/** Far more than an order mail needs. The rest is not read. */
const MAX_LENGTH = 400_000;

const decode = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi, (whole, decimal, hex, name) => {
    if (name) return ENTITIES[name] ?? whole;
    const code = decimal ? Number(decimal) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
  });

export type MailPicture = { name: string; link: string };

/**
 * The pictures of an HTML mail that say what they show, in their order. Shops put a product's name there. The same
 * product seen from another side counts once. Only the addresses are read here, nothing is loaded.
 */
export function picturesInMail(source: string): MailPicture[] {
  const html = source.slice(0, MAX_LENGTH);
  const found: (MailPicture & { file: string })[] = [];
  for (const [tag] of html.matchAll(/<img\s[^<>]{1,2000}>/gi)) {
    const value = (key: string) => {
      const match = new RegExp(`\\s${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
      return decode(match?.[1] ?? match?.[2] ?? "")
        .replace(/\s+/g, " ")
        .trim();
    };
    const [name, link] = [value("alt"), value("src")];
    if (!name || !URL.canParse(link)) continue;
    const { protocol, origin, pathname } = new URL(link);
    const file = origin + pathname;
    const last = found.at(-1);
    if (protocol === "https:" && !(last?.name === name && last.file === file)) found.push({ name, link, file });
  }
  return found.map(({ name, link }) => ({ name, link }));
}

/**
 * The text of an HTML mail, one line per row and a tab between cells, the way `readPurchase` expects it. One pass from
 * front to back: a mail can be made to be slow. Nothing in it is loaded or run.
 */
export function htmlToText(source: string): string {
  const html = source.slice(0, MAX_LENGTH);
  const lower = html.toLowerCase();
  const parts: string[] = [];
  let at = 0;
  while (at < html.length) {
    const open = html.indexOf("<", at);
    if (open < 0) {
      parts.push(html.slice(at));
      break;
    }
    parts.push(html.slice(at, open).replace(/\s+/g, " "));
    if (html.startsWith("<!--", open)) {
      const end = html.indexOf("-->", open);
      if (end < 0) break;
      at = end + 3;
      continue;
    }
    const close = html.indexOf(">", open);
    if (close < 0) break;
    const name = /^\/?([a-z][a-z0-9]*)/.exec(lower.slice(open + 1, open + 20))?.[1];
    at = close + 1;
    if (!name) continue;
    if (HIDDEN.has(name) && html[open + 1] !== "/" && html[close - 1] !== "/") {
      const end = lower.indexOf(`</${name}`, close);
      if (end < 0) break;
      at = end;
    } else if (name === "td" || name === "th") parts.push(html[open + 1] === "/" ? "\t" : "");
    else if (BLOCKS.has(name)) parts.push("\n");
  }
  return decode(parts.join(""));
}
