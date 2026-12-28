import { createServer, request, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { picturesIn } from "@/features/orders/shop-picture";
import { isPublicAddress, loadPublic, publicUrl, type Transport } from "@/lib/public-fetch";

describe("which addresses the server may open", () => {
  it.each([
    "http://127.0.0.1/",
    "https://127.0.0.1/",
    "https://2130706433/",
    "https://0x7f.1/",
    "https://[::1]/",
    "https://[::ffff:10.0.0.1]/",
    "https://localhost/",
    "https://app.localhost/",
    "https://db.internal/",
    "https://shop.example:8443/",
    "http://shop.example:8080/",
    "https://me:secret@shop.example/",
    "https://169.254.169.254/latest",
    "file:///etc/passwd",
    "ftp://shop.example/",
    "javascript:alert(1)",
    "data:text/html,x",
    "shop",
    "https://db.internal./",
    `https://shop.example/${"a".repeat(2100)}`,
  ])("refuses %s", (address) => expect(publicUrl(address)).toBeNull());

  it("takes public pages, always encrypted and without the part after #", () => {
    expect(publicUrl("http://www.shop.example/vase?color=red#reviews")!.href).toBe(
      "https://www.shop.example/vase?color=red",
    );
    expect(publicUrl("//cdn.shop.example/a.jpg", "https://shop.example/x")!.href).toBe(
      "https://cdn.shop.example/a.jpg",
    );
  });

  it.each([
    "0.0.0.0",
    "10.1.2.3",
    "100.64.0.1",
    "127.0.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "198.18.0.1",
    "224.0.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "::ffff:127.0.0.1",
    "::ffff:8.8.8.8",
    "64:ff9b::a00:1",
    "fe80::1",
    "fd00::1",
    "ff02::1",
    "2002:a00:1::",
    "2001:0:1::",
    "2001:db8::1",
    "nonsense",
    "",
  ])("%s is not public", (ip) => expect(isPublicAddress(ip)).toBe(false));
  it.each(["8.8.8.8", "172.32.0.1", "2a00:1450:4001:80b::200e"])("%s is public", (ip) =>
    expect(isPublicAddress(ip)).toBe(true),
  );
});

describe("loading a page", () => {
  let server: Server | undefined;
  afterEach(() => {
    server?.closeAllConnections();
    server?.close();
  });
  /** The names point to public addresses, only the last step goes to a server on this machine. */
  async function shop(answer: RequestListener, names: Record<string, string[]> = { "shop.example": ["8.8.8.8"] }) {
    server = createServer(answer);
    await new Promise<void>((ready) => server!.listen(0, "127.0.0.1", ready));
    const { port } = server.address() as AddressInfo;
    const asked: string[] = [];
    const transport: Transport = {
      lookup: async (host) =>
        (names[host] ?? []).map((address) => ({ address, family: address.includes(":") ? 6 : 4 })),
      request: ((url: URL, options: object, back: never) => {
        asked.push(url.href);
        const rest = { ...options, lookup: undefined };
        return request(
          {
            ...rest,
            host: "127.0.0.1",
            port,
            path: url.pathname + url.search,
            headers: { host: url.host, ...(options as { headers: object }).headers },
          },
          back,
        );
      }) as never,
    };
    const load = (address: string, more: { maxBytes?: number; cut?: boolean; ms?: number } = {}) =>
      loadPublic(
        address,
        { accept: "*/*", maxBytes: more.maxBytes ?? 1000, cut: more.cut, signal: AbortSignal.timeout(more.ms ?? 2000) },
        transport,
      );
    return { load, asked };
  }
  const text = (r: Awaited<ReturnType<typeof loadPublic>>) =>
    r.ok ? new TextDecoder().decode(r.data.bytes) : r.reason;

  it("reads plain and packed answers and sends nothing about the person", async () => {
    const seen: object[] = [];
    const { load } = await shop((req, res) => {
      seen.push(req.headers);
      if (req.url === "/gzip") return void res.writeHead(200, { "content-encoding": "gzip" }).end(gzipSync("packed"));
      if (req.url === "/br")
        return void res.writeHead(200, { "content-encoding": "br" }).end(brotliCompressSync("tight"));
      res.end("plain");
    });
    expect(text(await load("https://shop.example/"))).toBe("plain");
    expect(text(await load("https://shop.example/gzip"))).toBe("packed");
    expect(text(await load("https://shop.example/br"))).toBe("tight");
    expect(Object.keys(seen[0]!).sort()).toEqual(["accept", "accept-encoding", "connection", "host", "user-agent"]);
  });

  it("checks every redirect again", async () => {
    const { load, asked } = await shop(
      (req, res) => {
        const to = { "/a": "/b", "/in": "https://10.0.0.5/", "/name": "https://trap.example/", "/loop": "/loop" }[
          req.url!
        ];
        if (to) res.writeHead(302, { location: to }).end();
        else res.end("there");
      },
      { "shop.example": ["8.8.8.8"], "trap.example": ["192.168.0.1"] },
    );
    expect(text(await load("https://shop.example/a"))).toBe("there");
    expect(text(await load("https://shop.example/in"))).toBe("address");
    expect(text(await load("https://shop.example/name"))).toBe("address");
    expect(text(await load("https://shop.example/loop"))).toBe("refused");
    expect(asked.some((a) => a.includes("trap") || a.includes("10.0.0.5"))).toBe(false);
  });

  it("refuses a name as soon as one of its addresses is private, or it has none", async () => {
    const { load, asked } = await shop((_, res) => res.end("x"), { "mixed.example": ["8.8.8.8", "127.0.0.1"] });
    expect(text(await load("https://mixed.example/"))).toBe("address");
    expect(text(await load("https://nowhere.example/"))).toBe("address");
    expect(asked).toEqual([]);
  });

  it("stops at the size limit, also when the answer is packed", async () => {
    const { load } = await shop((req, res) => {
      if (req.url === "/bomb")
        return void res.writeHead(200, { "content-encoding": "gzip" }).end(gzipSync("x".repeat(5_000_000)));
      res.end("y".repeat(5000));
    });
    expect(text(await load("https://shop.example/bomb"))).toBe("refused");
    expect(text(await load("https://shop.example/"))).toBe("refused");
    expect(text(await load("https://shop.example/", { cut: true })).length).toBe(1000);
  });

  it("gives up when a shop refuses, breaks off or never answers", async () => {
    const { load } = await shop((req, res) => {
      if (req.url === "/403") return void res.writeHead(403).end();
      if (req.url === "/broken") return void res.writeHead(200, { "content-encoding": "gzip" }).end("not packed");
      if (req.url === "/cut") {
        res.writeHead(200, { "content-length": "100" });
        res.write("half");
        setTimeout(() => res.destroy(), 20);
      }
    });
    expect(text(await load("https://shop.example/403"))).toBe("refused");
    expect(text(await load("https://shop.example/broken"))).toBe("unreachable");
    expect(text(await load("https://shop.example/cut"))).toBe("unreachable");
    expect(text(await load("https://shop.example/never", { ms: 100 }))).toBe("unreachable");
  });
});

describe("the product's picture in a page", () => {
  const ld = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
  it("prefers what the shop marks as the product over the shared picture", () => {
    const html = `<meta property="og:image" content="https://s.example/logo.png">${ld({
      "@graph": [
        { "@type": "Organization", image: "/firm.png" },
        { "@type": ["Thing", "Product"], image: [{ url: "/vase.jpg" }, "/b.jpg"] },
      ],
    })}`;
    expect(picturesIn(html)).toEqual(["/vase.jpg", "https://s.example/logo.png"]);
  });
  it("reads the shared picture in any order and quoting, with escaped signs", () => {
    expect(picturesIn(`<META content='https://s.example/a.jpg?w=1&amp;h=2' property=og:image />`)).toEqual([
      "https://s.example/a.jpg?w=1&h=2",
    ]);
    expect(picturesIn(`<meta name="twitter:image" content="/t.webp">`)).toEqual(["/t.webp"]);
  });
  it("survives broken data and pages without a picture", () => {
    expect(
      picturesIn(`<script type="application/ld+json">{oops</script><meta property="og:image" content="/a.png">`),
    ).toEqual(["/a.png"]);
    expect(picturesIn("<h1>Robot check</h1>")).toEqual([]);
    expect(picturesIn("")).toEqual([]);
  });
  it("is not slowed down by a page made for that", () => {
    const start = performance.now();
    picturesIn("<meta ".repeat(330_000));
    picturesIn('<script type="application/ld+json">'.repeat(50_000));
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
