"use client";

import { useEffect } from "react";
import { describeError } from "./describe";

const MAX_PER_PAGE = 5;
const seen = new Set<string>();

export function reportError(error: unknown) {
  // React hides errors from the server behind a digest. The server has reported those itself.
  if (error instanceof Error && "digest" in error) return;
  const body = JSON.stringify(describeError(error, window.location.pathname));
  if (seen.has(body) || seen.size >= MAX_PER_PAGE) return;
  seen.add(body);
  fetch("/api/errors", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}

/** Reports errors that happen outside of React, such as in a click handler. */
export function ErrorWatch() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => reportError(event.error);
    const onRejection = (event: PromiseRejectionEvent) => reportError(event.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
