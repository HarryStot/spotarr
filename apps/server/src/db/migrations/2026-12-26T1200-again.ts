import type { Kysely } from "kysely";

// 1 once a Retry was asked: the Identification then watches the video instead
// of trusting its caption.
// biome-ignore lint/suspicious/noExplicitAny: migrations see the schema as it was
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable("shares")
    .addColumn("again", "integer", (c) => c.notNull().defaultTo(0))
    .execute();
}
