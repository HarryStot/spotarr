import { z } from "zod";
import { SpotarrError } from "../../errors";

// A token of a Meta app made with "Unified login", the only one new apps get
// since October 2026. It reads the messages of the Instagram account it was made for.
export type InstagramConfig = { token: string };

export type InstagramAccount = { id: string; username: string };
export type InstagramMessage = z.infer<typeof Message>;

const API = "https://graph.facebook.com/v26.0";

const Person = z.object({ id: z.string(), username: z.string().nullish() });
const Accounts = z.object({ data: z.array(z.object({ id: z.string(), username: z.string() })) });
const Conversations = z.object({
  data: z.array(
    z.object({ id: z.string(), participants: z.object({ data: z.array(Person) }).nullish() }),
  ),
});
// Meta hardly documents a shared reel: every field may be missing.
const Message = z.object({
  id: z.string(),
  from: Person.nullish(),
  message: z.string().nullish(),
  // Meta's word for a message whose content it does not give: a reel, often.
  is_unsupported: z.boolean().nullish(),
  shares: z
    .object({
      data: z.array(
        z.object({
          url: z.string().nullish(),
          link: z.string().nullish(),
          name: z.string().nullish(),
          description: z.string().nullish(),
        }),
      ),
    })
    .nullish(),
  attachments: z
    .object({
      data: z.array(
        z.object({
          image_data: z.object({ url: z.string().nullish() }).nullish(),
          video_data: z.object({ url: z.string().nullish() }).nullish(),
        }),
      ),
    })
    .nullish(),
});
const Conversation = z.object({ messages: z.object({ data: z.array(Message) }).optional() });
const Refusal = z.object({ error: z.object({ message: z.string(), code: z.number() }) });

// The Instagram account the token was made for.
export async function instagramAccount(config: InstagramConfig): Promise<InstagramAccount> {
  const query = { fields: "id,username" };
  const accounts = Accounts.parse(await get(config, "/me/assigned_instagram_accounts", query));
  const account = accounts.data[0];
  if (!account) {
    throw new SpotarrError(
      "unavailable",
      "the token opens no Instagram account: choose yours in the app's configuration, then make a new token",
    );
  }
  return account;
}

// The last messages of the conversation with `username`, newest first: 20 at
// most, Meta gives no more. Nobody else's conversation is read. Fails when Meta
// gives no such conversation: it leaves out, without a word, those of people
// with no role on the app.
export async function messagesWith(
  config: InstagramConfig,
  account: InstagramAccount,
  username: string,
): Promise<InstagramMessage[]> {
  const conversations = Conversations.parse(
    await get(config, `/${account.id}/conversations`, {
      platform: "instagram",
      fields: "id,participants",
    }),
  );
  const conversation = conversations.data.find((c) =>
    c.participants?.data.some((p) => p.username?.toLowerCase() === username.toLowerCase()),
  );
  if (!conversation) {
    throw new SpotarrError(
      "unavailable",
      `Meta shows @${account.username} no message from @${username} (${conversations.data.length} other conversations). If you sent one: add @${username} as a tester of the Meta app, and allow access to messages in Instagram's settings for @${account.username}`,
    );
  }

  // `shares` may need its own fields to say anything, and Meta refuses the whole
  // request (code 100) when it does not know one: then it is asked as it is.
  const read = (shares: string) =>
    get(config, `/${conversation.id}`, {
      fields: `messages.limit(20){id,from,message,is_unsupported,attachments,${shares}}`,
    });
  const answer = await read("shares{url,link,name,description}").catch((error) => {
    if (error instanceof UnknownField) return read("shares");
    throw error;
  });
  return Conversation.parse(answer).messages?.data ?? [];
}

class UnknownField extends SpotarrError {}

async function get(
  { token }: InstagramConfig,
  path: string,
  query: Record<string, string>,
): Promise<unknown> {
  const res = await fetch(`${API}${path}?${new URLSearchParams(query)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20_000),
  }).catch((error) => {
    throw new SpotarrError("unavailable", `Instagram could not be reached: ${String(error)}`);
  });
  const body = await res.json().catch(() => undefined);
  if (res.ok) return body;

  const refusal = Refusal.safeParse(body).data?.error;
  if (refusal?.code === 190) {
    throw new SpotarrError("unavailable", "Meta refused the token: make a new one");
  }
  const reason = `Instagram answered ${res.status}: ${refusal?.message ?? "no reason given"}`;
  if (refusal?.code === 100) throw new UnknownField("unavailable", reason);
  throw new SpotarrError("unavailable", reason);
}
