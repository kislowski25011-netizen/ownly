/** A link to something in the user's own data. Built by the server from query results, never by the model. */
export type RecordLink = { ref: string; href: string; title: string; detail: string };
export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  records: RecordLink[];
  engine: "builtin" | "model";
};
export type StreamEvent =
  | { type: "activity"; label: string }
  | { type: "text"; delta: string }
  | { type: "done"; conversationId: string; records: RecordLink[]; engine: "builtin" | "model" }
  | { type: "error"; message: string };
