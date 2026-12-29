import type { Kysely } from "kysely";

// A Share whose Identification took too long waits until `retry_at`, then is
// tried again. `timeouts` counts them, to give up after a few.
// biome-ignore lint/suspicious/noExplicitAny: migrations see the schema as it was
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable("shares")
    .addColumn("timeouts", "integer", (c) => c.notNull().defaultTo(0))
    .execute();
  await db.schema.alterTable("shares").addColumn("retry_at", "text").execute();
}
