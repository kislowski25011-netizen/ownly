import "server-only";
import { lookup as dnsLookup } from "node:dns/promises";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP } from "node:net";
import type { Readable } from "node:stream";
import { createBrotliDecompress, createGunzip } from "node:zlib";

/*
 * Loads an address that a person typed. Everything here is about what such an address must not reach: our own network,
 * the machine itself, or the metadata service of the host. The name is looked up once, every answer is checked, and the
 * connection uses exactly the checked answer, so a second lookup cannot lead elsewhere.
 */

const special = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const)
  special.addSubnet(net, bits, "ipv4");
// Of IPv6 only the public range counts at all. Inside it these carry IPv4 addresses or are reserved.
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
for (const [net, bits] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
] as const)
  special.addSubnet(net, bits, "ipv6");

export function isPublicAddress(ip: string) {
  const kind = isIP(ip);
  if (kind === 4) return !special.check(ip, "ipv4");
  return kind === 6 && publicV6.check(ip, "ipv6") && !special.check(ip, "ipv6");
}

/** An https address with a real name, no password and the usual port. Null for everything else. */
export function publicUrl(text: string, base?: string): URL | null {
  if (text.length > 2048 || !URL.canParse(text, base)) return null;
  const url = new URL(text, base);
  if (url.protocol === "http:" && !url.port) url.protocol = "https:";
  const host = url.hostname.replace(/\.$/, "");
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  if (host.startsWith("[") || isIP(host) || !host.includes(".")) return null;
  if (/\.(local|localhost|internal|intranet|lan|home|corp|arpa|test|invalid|onion)$/i.test(host)) return null;
  url.hash = "";
  return url;
}

export type Loaded = { url: string; type: string; bytes: Uint8Array };
export type LoadResult = { ok: true; data: Loaded } | { ok: false; reason: "address" | "refused" | "unreachable" };
type Address = { address: string; family: number };
export type Transport = { lookup: (host: string) => Promise<Address[]>; request: typeof httpsRequest };
const real: Transport = { lookup: (host) => dnsLookup(host, { all: true, order: "ipv4first" }), request: httpsRequest };

type Options = {
  accept: string;
  /** Counted after unpacking, so a small packed answer cannot become a huge one. */
  maxBytes: number;
  /** Keep the beginning of an answer that is too long, instead of refusing it. */
  cut?: boolean;
  signal: AbortSignal;
};

const MAX_REDIRECTS = 4;

export async function loadPublic(address: string, options: Options, transport = real): Promise<LoadResult> {
  let url = publicUrl(address);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!url) return { ok: false, reason: "address" };
      const found = await before(options.signal, transport.lookup(url.hostname));
      if (found.length === 0 || !found.every((a) => isPublicAddress(a.address)))
        return { ok: false, reason: "address" };
      const answer = await ask(url, found[0]!, options, transport);
      if ("next" in answer) url = publicUrl(answer.next, url.href);
      else return answer;
    }
    return { ok: false, reason: "refused" };
  } catch {
    // The address is not logged: it can show what someone bought.
    return { ok: false, reason: "unreachable" };
  }
}

const before = <T>(signal: AbortSignal, work: Promise<T>) =>
  new Promise<T>((ready, stop) => {
    signal.throwIfAborted();
    signal.addEventListener("abort", () => stop(new Error("timeout")), { once: true });
    work.then(ready, stop);
  });

function ask(url: URL, to: Address, { accept, maxBytes, cut, signal }: Options, { request }: Transport) {
  return new Promise<LoadResult | { next: string }>((ready, stop) => {
    const req = request(
      url,
      {
        signal,
        agent: false,
        lookup: (_host, o, back) => (o.all ? back(null, [to]) : back(null, to.address, to.family)),
        // Says who asks. No cookies, no address of our page, nothing about the person.
        headers: {
          "User-Agent": "OWNLY-AI/1.0 (product picture, asked for by a user)",
          Accept: accept,
          "Accept-Encoding": "gzip, br",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const close = <T extends LoadResult | { next: string }>(result: T) => {
          ready(result);
          req.destroy();
        };
        if (status >= 300 && status < 400 && res.headers.location) return close({ next: res.headers.location });
        if (status !== 200) return close({ ok: false, reason: "refused" });
        const packed = res.headers["content-encoding"]?.toLowerCase();
        const unpack = packed === "gzip" ? createGunzip() : packed === "br" ? createBrotliDecompress() : null;
        if (packed && packed !== "identity" && !unpack) return close({ ok: false, reason: "refused" });
        const body: Readable = unpack ? res.pipe(unpack) : res;
        const parts: Buffer[] = [];
        let size = 0;
        const finish = () =>
          close({
            ok: true,
            data: {
              url: url.href,
              type: (res.headers["content-type"] ?? "").split(";")[0]!.trim().toLowerCase(),
              bytes: new Uint8Array(Buffer.concat(parts).subarray(0, maxBytes)),
            },
          });
        body.on("data", (part: Buffer) => {
          parts.push(part);
          size += part.length;
          if (size <= maxBytes) return;
          body.removeAllListeners("data");
          if (cut) finish();
          else close({ ok: false, reason: "refused" });
        });
        body.on("end", finish);
        body.on("error", stop);
        res.on("error", stop);
        res.on("aborted", () => stop(new Error("aborted")));
      },
    );
    req.on("error", stop);
    req.end();
  });
}
