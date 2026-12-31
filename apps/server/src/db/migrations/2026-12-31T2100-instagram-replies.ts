import type { Kysely } from "kysely";

// The Instagram messages waiting for their Share's titles, to be answered: a
// restart in between loses none. A row goes once answered.
// biome-ignore lint/suspicious/noExplicitAny: migrations see the schema as it was
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable("instagram_replies")
    .addColumn("message_id", "text", (c) => c.notNull())
    .addColumn("share_id", "text", (c) => c.notNull().references("shares.id").onDelete("cascade"))
    // Who wrote, by the number Meta gives them.
    .addColumn("recipient_id", "text", (c) => c.notNull())
    .addPrimaryKeyConstraint("instagram_replies_pk", ["message_id", "share_id"])
    .execute();
}
