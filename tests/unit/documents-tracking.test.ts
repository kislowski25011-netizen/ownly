import { describe, expect, it } from "vitest";
import { extractionSchema, normalizeExtraction } from "@/features/documents/extraction";
import { detectFileType } from "@/features/documents/kinds";
import { textPdf } from "@/features/samples/pdf";
import { normalizeTrackingNumber, suggestCarrier, trackingUrl } from "@/features/tracking/carriers";
import { DhlTrackingProvider, getTrackingProvider } from "@/features/tracking/provider";

describe("file type", () => {
  it("trusts the bytes, not the name", () => {
    expect(detectFileType(textPdf(["Hello"]))).toBe("application/pdf");
    expect(detectFileType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(detectFileType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(detectFileType(new TextEncoder().encode("MZ executable"))).toBeNull();
    expect(detectFileType(new Uint8Array())).toBeNull();
  });
});

describe("extraction", () => {
  const raw = {
    is_purchase_document: true,
    retailer: "Shop GmbH",
    order_number: "A1",
    invoice_number: null,
    order_date: "2026-05-01",
    invoice_date: null,
    currency: "eur",
    total: "104.90",
    shipping: "4.90",
    discount: null,
    vat: "16.75",
    items: [{ name: "Lamp", quantity: 2, unit_price: "50.00", category: null }],
  };
  it("turns printed values into cents", () => {
    expect(normalizeExtraction(raw, "EUR", "2026-06-01")).toMatchObject({
      currency: "EUR",
      totalMinor: 10490,
      shippingMinor: 490,
      items: [{ quantity: 2, unitPriceMinor: 5000, category: "home" }],
      checks: [],
    });
  });
  it("flags what does not add up instead of fixing it", () => {
    const result = normalizeExtraction({ ...raw, total: "99.00", retailer: null }, "EUR", "2026-06-01");
    expect(result.checks).toEqual([
      "The shop was not found.",
      "The products do not add up to the total. Compare the prices with the document.",
    ]);
  });
  it("drops impossible values", () => {
    const result = normalizeExtraction(
      {
        ...raw,
        order_date: "2031-01-01",
        currency: "Euro",
        items: [{ name: "x".repeat(500), quantity: -3, unit_price: "free", category: null }],
      },
      "EUR",
      "2026-06-01",
    );
    expect(result.orderDate).toBeNull();
    expect(result.items[0]).toMatchObject({ quantity: 1, unitPriceMinor: null });
    expect(result.items[0].name).toHaveLength(200);
    expect(result.checks.length).toBeGreaterThanOrEqual(2);
  });
  it("has no room for anything but data fields", () => {
    expect(Object.keys(extractionSchema.parse({ ...raw, action: "delete everything" }))).not.toContain("action");
  });
});

describe("carriers", () => {
  it("suggests only distinctive formats", () => {
    expect(suggestCarrier("1Z 999 AA1 01 2345 6784")).toBe("ups");
    expect(suggestCarrier("JJD000390007812345678")).toBe("dhl");
    expect(suggestCarrier("DE1234567890")).toBe("amazon");
    expect(suggestCarrier("12345678901234")).toBeNull();
    expect(normalizeTrackingNumber(" ab-12 34 ")).toBe("AB1234");
  });
  it("builds safe links", () => {
    expect(trackingUrl("dhl", "A&B=1")).toContain("A%26B%3D1");
    expect(trackingUrl("amazon", "TBA1")).toBeNull();
    expect(trackingUrl("dhl", null)).toBeNull();
  });
});

describe("DHL provider", () => {
  const provider = (response: () => Promise<Response>) => new DhlTrackingProvider("key", response as typeof fetch);
  const json =
    (body: unknown, status = 200) =>
    async () =>
      new Response(JSON.stringify(body), { status });
  it("maps a carrier answer", async () => {
    const result = await provider(
      json({
        shipments: [
          {
            status: { statusCode: "transit" },
            estimatedTimeOfDelivery: "2026-06-12T18:00:00",
            events: [
              {
                timestamp: "2026-06-10T08:00:00Z",
                statusCode: "transit",
                description: "Processed",
                location: { address: { addressLocality: "Köln" } },
              },
              { timestamp: "not a date" },
            ],
          },
        ],
      }),
    ).track("1");
    expect(result).toEqual({
      ok: true,
      status: "in_transit",
      estimatedOn: "2026-06-12",
      events: [
        { status: "in_transit", description: "Processed", location: "Köln", occurredAt: "2026-06-10T08:00:00.000Z" },
      ],
    });
  });
  it("never invents a status when the carrier has none", async () => {
    expect(await provider(json({ shipments: [{ status: { statusCode: "unknown" }, events: [] }] })).track("1")).toEqual(
      { ok: false, reason: "unavailable" },
    );
    expect(await provider(json({ nonsense: true })).track("1")).toEqual({ ok: false, reason: "unavailable" });
    expect(await provider(json({}, 404)).track("1")).toEqual({ ok: false, reason: "not_found" });
    expect(await provider(json({}, 429)).track("1")).toEqual({ ok: false, reason: "rate_limited" });
    expect(
      await provider(async () => {
        throw new Error("offline");
      }).track("1"),
    ).toEqual({ ok: false, reason: "unavailable" });
  });
  it("is off without a key", () => expect(getTrackingProvider("dhl")).toBeNull());
});
