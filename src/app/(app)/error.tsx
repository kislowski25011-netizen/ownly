"use client";

import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="grid max-w-prose justify-items-start gap-3 py-10">
      <h1 className="text-2xl">This page could not be loaded</h1>
      <p className="text-muted">Your data is safe. This is usually a short connection problem.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
