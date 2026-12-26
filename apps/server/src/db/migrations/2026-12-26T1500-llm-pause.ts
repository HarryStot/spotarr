import type { Kysely } from "kysely";

// One row while the LLM's limit is reached: no Share is identified before
// `until`. `pauses` counts those in a row, to wait longer each time.
// biome-ignore lint/suspicious/noExplicitAny: migrations see the schema as it was
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable("llm_pause")
    .addColumn("id", "integer", (c) => c.primaryKey().notNull())
    .addColumn("until", "text", (c) => c.notNull())
    .addColumn("pauses", "integer", (c) => c.notNull())
    .execute();
}
