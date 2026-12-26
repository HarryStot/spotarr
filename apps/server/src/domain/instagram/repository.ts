import type { Kysely } from "kysely";
import type { DB } from "../../db";

// The Instagram messages already read: Meta gives the same last 20 every time.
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
}
