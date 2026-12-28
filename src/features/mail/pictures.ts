import type { MailDetails } from "./find";

type Pictures = MailDetails["pictures"];
/** Together they have to fit into the row of a mail beside everything else. */
const MAX_LENGTH = 6000;

const plain = (name: string) => name.toLowerCase().replace(/\s+/g, " ").trim();
/** "Hoodie" shows the product "Hoodie, 170, grey": behind the name a mail writes the size and the colour. */
const shows = (picture: string, product: string) => {
  const [short, long] = [plain(picture), plain(product)];
  return long === short || long.startsWith(`${short},`);
};

/** The pictures that show one of the products. Logos, buttons and advertising stay out. */
export function productPictures(all: Pictures, products: { name: string }[]): Pictures {
  let length = 0;
  return all
    .filter((p) => p.link.length <= 600 && p.name.length <= 200 && products.some((i) => shows(p.name, i.name)))
    .slice(0, 40)
    .filter((p) => (length += p.name.length + p.link.length) <= MAX_LENGTH);
}

/**
 * Which picture belongs to which product. Two products can have the same name and differ in colour. Then their order
 * decides, and only if there is one picture for each. A wrong picture would be worse than none.
 */
export function matchPictures(items: { id: string; name: string }[], pictures: Pictures) {
  const links = new Map<string, string>();
  for (const name of new Set(pictures.map((p) => plain(p.name)))) {
    const same = pictures.filter((p) => plain(p.name) === name);
    const fits = items.filter((i) => !links.has(i.id) && shows(name, i.name));
    if (same.length === fits.length) fits.forEach((item, i) => links.set(item.id, same[i]!.link));
    else if (new Set(same.map((p) => p.link)).size === 1) for (const item of fits) links.set(item.id, same[0]!.link);
  }
  return links;
}
