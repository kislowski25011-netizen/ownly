/*
 * Finds the product's picture in the page of a shop. The page is foreign text: only an address is taken from it, and
 * that address goes through the same checks as one that a person typed.
 */

const LONGEST_TAG = 4000;

const plain = (text: string) =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&#x0*27;|&apos;/gi, "'")
    .replace(/&#0*47;|&#x0*2f;/gi, "/")
    .replace(/&amp;|&#0*38;|&#x0*26;/gi, "&")
    .trim();

function attribute(tag: string, name: string) {
  const found = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>"']+))`, "i").exec(tag);
  return found ? plain(found[1] ?? found[2] ?? found[3] ?? "") : null;
}

/** Every opening tag of one kind. Goes through the page once and gives up on endless tags, so none can slow it down. */
function* tags(html: string, name: string): Generator<{ tag: string; end: number }> {
  const low = html.toLowerCase();
  let at = low.indexOf(`<${name}`);
  for (let seen = 0; at >= 0 && seen < 2000; seen++) {
    const length = html.slice(at, at + LONGEST_TAG).indexOf(">") + 1;
    const end = at + (length || LONGEST_TAG);
    if (length) yield { tag: html.slice(at, end), end };
    at = low.indexOf(`<${name}`, end);
  }
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function firstAddress(value: Json | undefined): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (Array.isArray(value)) return value.length > 0 ? firstAddress(value[0]) : null;
  if (value && typeof value === "object") return firstAddress(value.contentUrl) ?? firstAddress(value.url);
  return null;
}

/** The first thing on the page that calls itself a product and has a picture. */
function productPicture(root: Json): string | null {
  const open: Json[] = [root];
  for (let seen = 0; open.length > 0 && seen < 5000; seen++) {
    const value = open.shift()!;
    if (Array.isArray(value)) open.push(...value.slice(0, 200));
    else if (value && typeof value === "object") {
      const kinds = [value["@type"]].flat();
      if (kinds.some((k) => typeof k === "string" && /(^|\/)(Product|ProductGroup|IndividualProduct|Book)$/.test(k))) {
        const picture = firstAddress(value.image);
        if (picture) return picture;
      }
      open.push(...Object.values(value).filter((v) => v !== null && typeof v === "object"));
    }
  }
  return null;
}

/** Best first: what the shop marks as the product's picture, then the one it hands out when a link is shared. */
export function picturesIn(html: string): string[] {
  const found: string[] = [];
  const low = html.toLowerCase();
  for (const { tag, end } of tags(html, "script")) {
    if (attribute(tag, "type")?.toLowerCase() !== "application/ld+json") continue;
    const stop = low.indexOf("</script", end);
    if (stop < 0) break;
    try {
      const picture = productPicture(JSON.parse(html.slice(end, stop)) as Json);
      if (picture) found.push(picture);
    } catch {
      // Some shops write broken data. The shared picture below still helps.
    }
  }
  const shared = new Map<string, string>();
  for (const { tag } of tags(html, "meta")) {
    const name = (attribute(tag, "property") ?? attribute(tag, "name"))?.toLowerCase();
    const content = attribute(tag, "content");
    if (name && content && !shared.has(name)) shared.set(name, content);
  }
  for (const name of ["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"]) {
    const picture = shared.get(name);
    if (picture) found.push(picture);
  }
  return [...new Set(found)].slice(0, 3);
}
