export type SearchHit = {
  kind: "order" | "document" | "list" | "page";
  href: string;
  title: string;
  detail?: string;
  /** Where the word was found when title and detail do not show it. */
  why?: string | null;
};
