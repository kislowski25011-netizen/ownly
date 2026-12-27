import type { Instrumentation } from "next";
import { describeError } from "@/features/errors/describe";
import { storeError } from "@/features/errors/store";

/** Next.js calls this for every error on the server that no code handled. */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  await storeError("server", describeError(error, context.routePath));
};
