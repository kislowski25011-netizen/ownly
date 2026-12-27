import type { Translate } from "@/i18n/translate";
import { RemoveSamples } from "./buttons";

/** Said once at the end of a page, not on every row: the names stay readable, and nobody takes it for real. */
export const SampleNote = ({ t }: { t: Translate }) => (
  <div className="mt-14 flex flex-wrap items-center gap-x-3 border-t pt-3 text-sm text-muted">
    <span>{t("Sample data. None of these purchases are real.")}</span>
    <span className="-ml-3 text-ink sm:ml-0">
      <RemoveSamples quiet />
    </span>
  </div>
);
