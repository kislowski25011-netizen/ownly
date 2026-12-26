import "server-only";
import type { Account } from "@/features/account/context";
import type { ChatMessage, RecordLink } from "./records";

export async function listConversations(account: Account) {
  const { data } = await account.db
    .from("ai_conversations")
    .select("id, title, updated_at")
    .order("updated_at", { ascending: false })
    .limit(30);
  return (data ?? []).map((c) => ({ id: c.id, title: c.title }));
}

export async function loadMessages(account: Account, conversationId: string): Promise<ChatMessage[]> {
  const { data, error } = await account.db
    .from("ai_messages")
    .select("id, role, content, records, engine")
    .eq("conversation_id", conversationId)
    .order("id")
    .limit(200);
  if (error) throw new Error("Could not load the conversation.");
  return data.map((m) => ({
    id: String(m.id),
    role: m.role as ChatMessage["role"],
    content: m.content,
    records: m.records as RecordLink[],
    engine: m.engine as ChatMessage["engine"],
  }));
}
