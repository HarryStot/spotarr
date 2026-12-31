import { z } from "zod";
import { SpotarrError } from "../../errors";

// A token of a Meta app made with "Unified login", the only one new apps get
// since October 2026. It opens the Instagram account it was made for.
export type InstagramConfig = { token: string };

export type InstagramAccount = { id: string; username: string };

const API = "https://graph.facebook.com/v26.0";

const Accounts = z.object({ data: z.array(z.object({ id: z.string(), username: z.string() })) });
const Message = z.object({
  from: z.object({ id: z.string(), username: z.string().nullish() }).nullish(),
});
const Sent = z.object({ message_id: z.string() });
const Refusal = z.object({
  error: z.object({
    message: z.string(),
    code: z.number(),
    // Says more than `message`, when it is there.
    error_user_msg: z.string().nullish(),
  }),
});

// The Instagram account the token was made for.
export async function instagramAccount(config: InstagramConfig): Promise<InstagramAccount> {
  const query = { fields: "id,username" };
  const accounts = Accounts.parse(
    await call(config, "GET", "/me/assigned_instagram_accounts", query),
  );
  const account = accounts.data[0];
  if (!account) {
    throw new SpotarrError(
      "unavailable",
      "the token opens no Instagram account: choose yours in the app's configuration, then make a new token",
    );
  }
  return account;
}

// Asks Meta to send this account's messages to the app's webhook. Asked again,
// it changes nothing.
export async function subscribeToMessages(
  config: InstagramConfig,
  account: InstagramAccount,
): Promise<void> {
  const query = { subscribed_fields: "messages" };
  await call(config, "POST", `/${account.id}/subscribed_apps`, query);
}

// Who wrote a message: the username, which the webhook does not give, and the
// number Meta makes up for them, to answer. Undefined when Meta does not say.
export async function senderOf(
  config: InstagramConfig,
  messageId: string,
): Promise<{ id: string; username?: string | null } | undefined> {
  const path = `/${encodeURIComponent(messageId)}`;
  const message = Message.parse(await call(config, "GET", path, { fields: "from" }));
  return message.from ?? undefined;
}

// A button under a message: a tap sends its title as the user's answer, with the
// payload. 20 characters at most, phones only.
export type QuickReply = { title: string; payload: string };

// Writes to someone who wrote first, and gives the message's id. Meta allows it for 24 hours after their last
// message, up to 1000 bytes. It cannot quote their message: Meta refuses
// `reply_to` with the ids its webhook gives ("Message ID is invalid", 2026-12-31).
export async function sendMessage(
  config: InstagramConfig,
  recipientId: string,
  text: string,
  buttons: QuickReply[] = [],
): Promise<string> {
  const account = await instagramAccount(config);
  // Left out when there is none: Meta refuses an empty list.
  const quick_replies =
    buttons.length > 0 ? buttons.map((b) => ({ content_type: "text", ...b })) : undefined;
  const body = { recipient: { id: recipientId }, message: { text, quick_replies } };
  const sent = await call(config, "POST", `/${account.id}/messages`, {}, body);
  return Sent.parse(sent).message_id;
}

async function call(
  { token }: InstagramConfig,
  method: "GET" | "POST",
  path: string,
  query: Record<string, string>,
  body?: object,
): Promise<unknown> {
  const res = await fetch(`${API}${path}?${new URLSearchParams(query)}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  }).catch((error) => {
    throw new SpotarrError("unavailable", `Instagram could not be reached: ${String(error)}`);
  });
  const answer = await res.json().catch(() => undefined);
  if (res.ok) return answer;

  const refusal = Refusal.safeParse(answer).data?.error;
  if (refusal?.code === 190) {
    throw new SpotarrError("unavailable", "Meta refused the token: make a new one");
  }
  throw new SpotarrError(
    "unavailable",
    `Instagram answered ${res.status}: ${refusal?.error_user_msg ?? refusal?.message ?? "no reason given"}`,
  );
}
