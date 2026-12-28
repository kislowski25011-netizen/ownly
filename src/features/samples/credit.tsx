import { getT } from "@/i18n/server";
import { cn } from "@/lib/utils";

const link = "underline decoration-line underline-offset-4 hover:decoration-current";

/** The licence of the sample photos asks for the source, the licence and a word about changes. */
export async function SampleCredit({ className }: { className?: string }) {
  const t = await getT();
  return (
    <p className={cn("text-xs text-muted", className)}>
      {t.rich("Photos of the sample orders: {link}, {licence}, cut to fit.", {
        link: (
          <a
            href="https://amazon-berkeley-objects.s3.amazonaws.com/index.html"
            target="_blank"
            rel="noreferrer"
            className={link}
          >
            Amazon Berkeley Objects, Amazon.com
          </a>
        ),
        licence: (
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className={link}>
            CC BY 4.0
          </a>
        ),
      })}
    </p>
  );
}
