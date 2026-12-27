import { describe, expect, it } from "vitest";
import { describeError, placeOf } from "@/features/errors/describe";

const withStack = (message: string, stack: string, name = "TypeError") =>
  Object.assign(new Error(message), { name, stack });

describe("error reports", () => {
  it("keep the place without ids, searches or fragments", () => {
    expect(placeOf("/orders/3f2b8a10-1111-4222-8333-444455556666/edit?q=anna@example.com#x")).toBe("/orders/[id]/edit");
    expect(placeOf("")).toBe("/");
  });
  it("never contain the message, wherever the browser puts it", () => {
    const secret = "Pregnancy test for anna@example.com at /_next/anna.js:1:2";
    const chrome = withStack(
      secret,
      `TypeError: ${secret}\n    at save (https://ownly.example/_next/static/chunks/app.js?v=anna:10:200)\n    at https://evil.example/anna.js:3:4`,
    );
    const safari = withStack(secret, "save@https://ownly.example/_next/static/chunks/app.js:10:200\n@anna:1:1");
    for (const error of [chrome, safari]) {
      const report = describeError(error, "/orders");
      expect(report).toEqual({
        name: "TypeError",
        place: "/orders",
        frames: ["_next/static/chunks/app.js:10:200"],
      });
    }
  });
  it("cope with anything that can be thrown", () => {
    for (const thrown of ["text with anna@example.com", null, undefined, { name: "Anna" }])
      expect(describeError(thrown, "/")).toEqual({ name: "Error", place: "/", frames: [] });
    expect(describeError(withStack("", "", "Anna Smith 1990"), "/").name).toBe("Error");
  });
  it("read positions on the server, also in folders with brackets", () => {
    const error = withStack(
      "x",
      "Error: x\n    at Page (/app/.next/server/app/(app)/orders/[id]/page.js:5:7)",
      "Error",
    );
    expect(describeError(error, "/(app)/orders/[id]").frames).toEqual([
      ".next/server/app/(app)/orders/[id]/page.js:5:7",
    ]);
  });
});
