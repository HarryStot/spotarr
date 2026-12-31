import type { Kysely } from "kysely";

// The titles of each reply sent on Instagram, in its order: "add 2" is about
// them. No link to `shares`: were a deleted Share's list gone too, "add 2"
// would silently be about an older one.
// biome-ignore lint/suspicious/noExplicitAny: migrations see the schema as it was
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable("instagram_lists")
    .addColumn("id", "integer", (c) => c.primaryKey().autoIncrement().notNull())
    // The user's message, and Spotarr's reply to it: either can be quoted.
    .addColumn("message_id", "text", (c) => c.notNull())
    .addColumn("reply_id", "text", (c) => c.notNull())
    .addColumn("share_id", "text", (c) => c.notNull())
    // JSON: [{ tmdbId, type, title }]
    .addColumn("titles", "text", (c) => c.notNull())
    .execute();
}
