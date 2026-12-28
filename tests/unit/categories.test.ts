import { describe, expect, it } from "vitest";
import { suggestCategory } from "@/features/orders/categories";

describe("category suggestion", () => {
  it.each([
    ["Regenjacke, Größe M", "fashion"],
    ["Linen shirt, white", "fashion"],
    ["Kleiderschrank Eiche", "home"],
    ["USB-C Ladekabel 2 m", "electronics"],
    ["Wireless headphones", "electronics"],
    ["Kaffeemaschine", "electronics"],
    ["Kaffee, 1 kg Bohnen", "groceries"],
    ["Laufschuhe Herren 43", "sports"],
    ["Baby monitor", "kids"],
    ["Roman: Der Prozess", "media"],
    ["Elektrische Zahnbürste", "beauty"],
    ["Portable speaker", "electronics"],
    ["Langer Pullover, M, Blau/Cremefarben gestreift", "fashion"],
    ["Pailletten-Blazer, Goldfarben/Schwarz", "fashion"],
    ["Verzierter Maxirock, S", "fashion"],
    ["Lace top, S, black", "fashion"],
    ["Wandfarbe weiß 10 l", "hobby"],
    ["Handcreme", "beauty"],
  ])("%s is %s", (name, slug) => expect(suggestCategory(name)).toBe(slug));
  it.each(["", "12345", "Vegetable bowl", "Gutschein", "XR-2000"])("does not guess for %j", (name) =>
    expect(suggestCategory(name)).toBeNull(),
  );
});
