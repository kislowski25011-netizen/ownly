import type { Instrumentation } from "next";
import { describeError } from "@/features/errors/describe";
import { storeError } from "@/features/errors/store";
import { isSignedOut } from "@/lib/signed-out";

/** Runs once when a server starts. Whoever deploys sees in the log what the public pages still lack. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  const { missingOperatorVariables } = await import("@/lib/operator");
  const missing = missingOperatorVariables();
  if (missing.length)
    console.warn(`The operator's details are missing: ${missing.join(", ")}. The site says so and must not open yet.`);
}

/** Next.js calls this for every error on the server that no code handled. */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  // A session that ended is not a mistake in the code.
  if (isSignedOut(error)) return;
  await storeError("server", describeError(error, context.routePath));
};
