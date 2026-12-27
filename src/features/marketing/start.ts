import { isIsoDate, type IsoDate } from "@/lib/dates";
import type { FormStart } from "./components/deadline-form";

type Query = Record<string, string | string[] | undefined>;

/** What a form without scripts sent along. Anything that is not a day or a short word is dropped. */
export function readStart(query: Query, today: IsoDate, shop?: string): FormStart {
  const one = (name: string) => (typeof query[name] === "string" ? query[name] : "");
  const day = (name: string) => (isIsoDate(one(name)) ? one(name) : "");
  return {
    shop: shop ?? (/^[a-z0-9-]{1,80}$/.test(one("shop")) ? one("shop") : ""),
    delivered: day("delivered") || today,
    ordered: day("ordered"),
    seller: ["business", "private"].includes(one("seller")) ? one("seller") : "",
  };
}
