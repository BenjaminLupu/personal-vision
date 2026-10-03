// The assistant's calls to the Rust side (src-tauri/src/ai.rs): the key in the OS keychain, the
// models, the token count, and the conversation, whose answer comes back piece by piece.
import { Channel, invoke } from "@tauri-apps/api/core";

export type ChatEvent =
  | { event: "text"; data: { text: string } }
  | { event: "usage"; data: { input: number; output: number } }
  | { event: "done"; data: { stop: string } }
  | { event: "error"; data: { message: string } };

export type WireMessage = { role: "user" | "assistant"; content: string };

export type ChatRequest = {
  model: string;
  maxTokens: number;
  system: string;
  messages: WireMessage[];
  effort: string | null;
};

export const hasKey = () => invoke<boolean>("ai_has_key");
export const setKey = (key: string) => invoke<void>("ai_set_key", { key });
export const deleteKey = () => invoke<void>("ai_delete_key");
export const listModels = () => invoke<{ id: string; displayName: string }[]>("ai_list_models");
export const countTokens = (model: string, system: string, messages: WireMessage[]) =>
  invoke<number>("ai_count_tokens", { model, system, messages });
export const cancelChat = () => invoke<void>("ai_cancel");

/** Sends the conversation; `onEvent` gets the answer as it comes. Resolves when it is over. */
export async function chat(request: ChatRequest, onEvent: (event: ChatEvent) => void): Promise<void> {
  const channel = new Channel<ChatEvent>();
  channel.onmessage = onEvent;
  await invoke("ai_chat", { req: request, onEvent: channel });
}
