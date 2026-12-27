"use client";

import { useEffect } from "react";
import { setPageOwner } from "@/lib/signed-out";

/** Remembers in the browser for whom the page was made, so the login on top of it can compare. */
export function PageOwner({ id }: { id: string }) {
  useEffect(() => setPageOwner(id), [id]);
  return null;
}
