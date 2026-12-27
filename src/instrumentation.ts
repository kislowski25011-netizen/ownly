import type { Instrumentation } from "next";
import { describeError } from "@/features/errors/describe";
import { storeError } from "@/features/errors/store";
import { isSignedOut } from "@/lib/signed-out";

/** Next.js calls this for every error on the server that no code handled. */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  // A session that ended is not a mistake in the code.
  if (isSignedOut(error)) return;
  await storeError("server", describeError(error, context.routePath));
};
