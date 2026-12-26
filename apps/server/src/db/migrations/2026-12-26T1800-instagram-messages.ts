import type { Kysely } from "kysely";

// The Instagram messages already read, by Meta's id.
// biome-ignore lint/suspicious/noExplicitAny: migrations see the schema as it was
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable("instagram_messages")
    .addColumn("id", "text", (c) => c.primaryKey().notNull())
    .execute();
}
