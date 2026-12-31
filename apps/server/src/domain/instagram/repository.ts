import type { Kysely } from "kysely";
import { z } from "zod";
import type { DB } from "../../db";
import { CandidateSchema } from "../shares/types";

// A message to answer once its Share is identified, and who wrote it.
export type WaitingMessage = { messageId: string; recipientId: string };

// The titles a reply showed, in its order.
const ListedTitlesSchema = z.array(CandidateSchema.pick({ tmdbId: true, type: true, title: true }));
export type ListedTitle = z.infer<typeof ListedTitlesSchema>[number];
// `messageId` is the user's message the reply answered.
export type TitleList = { messageId: string; shareId: string; titles: ListedTitle[] };

// The Instagram messages already read, since Meta may send one twice, and those
// waiting for a reply. And the titles of each reply, for what the user answers.
export class InstagramInbox {
  constructor(private readonly db: Kysely<DB>) {}

  async has(messageId: string): Promise<boolean> {
    const row = await this.db
      .selectFrom("instagram_messages")
      .select("id")
      .where("id", "=", messageId)
      .executeTakeFirst();
    return row !== undefined;
  }

  async add(messageId: string): Promise<void> {
    await this.db
      .insertInto("instagram_messages")
      .values({ id: messageId })
      .onConflict((oc) => oc.doNothing())
      .execute();
  }

  async addWaiting({ messageId, recipientId }: WaitingMessage, shareId: string): Promise<void> {
    await this.db
      .insertInto("instagram_replies")
      .values({ message_id: messageId, share_id: shareId, recipient_id: recipientId })
      .onConflict((oc) => oc.doNothing())
      .execute();
  }

  // The messages waiting for this Share's titles, which no longer wait.
  async takeWaiting(shareId: string): Promise<WaitingMessage[]> {
    const rows = await this.db
      .deleteFrom("instagram_replies")
      .where("share_id", "=", shareId)
      .returning(["message_id", "recipient_id"])
      .execute();
    return rows.map((row) => ({ messageId: row.message_id, recipientId: row.recipient_id }));
  }

  async addList(replyId: string, { messageId, shareId, titles }: TitleList): Promise<void> {
    await this.db
      .insertInto("instagram_lists")
      .values({
        message_id: messageId,
        reply_id: replyId,
        share_id: shareId,
        titles: JSON.stringify(ListedTitlesSchema.parse(titles)),
      })
      .execute();
  }

  // The titles of the last reply, or of the message quoted: the user's or its reply.
  async findList(quotedId?: string): Promise<TitleList | undefined> {
    let query = this.db.selectFrom("instagram_lists").select(["message_id", "share_id", "titles"]);
    if (quotedId) {
      query = query.where((eb) =>
        eb.or([eb("message_id", "=", quotedId), eb("reply_id", "=", quotedId)]),
      );
    }
    const row = await query.orderBy("id", "desc").limit(1).executeTakeFirst();
    if (!row) return undefined;
    return {
      messageId: row.message_id,
      shareId: row.share_id,
      titles: ListedTitlesSchema.parse(JSON.parse(row.titles)),
    };
  }
}
