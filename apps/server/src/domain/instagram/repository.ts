import type { Kysely } from "kysely";
import type { DB } from "../../db";

// A message to answer once its Share is identified, and who wrote it.
export type WaitingMessage = { messageId: string; recipientId: string };

// The Instagram messages already read, since Meta may send one twice, and those
// waiting for a reply.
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

  // The messages waiting for this Share, which no longer wait.
  async takeWaiting(shareId: string): Promise<WaitingMessage[]> {
    const rows = await this.db
      .deleteFrom("instagram_replies")
      .where("share_id", "=", shareId)
      .returning(["message_id", "recipient_id"])
      .execute();
    return rows.map((row) => ({ messageId: row.message_id, recipientId: row.recipient_id }));
  }
}
