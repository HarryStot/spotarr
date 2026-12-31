import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql } from "kysely";
import { openDatabase } from "./index";
import { up as upSearch } from "./migrations/2026-12-26T1100-search";

test("a SELECT returns rows through the bun:sqlite dialect", async () => {
  const db = await openDatabase(":memory:");
  await db.insertInto("shares").values({ id: "shr_1", input_url: "https://x.test/a" }).execute();

  const rows = await db.selectFrom("shares").select(["id", "status", "candidates"]).execute();

  expect(rows).toEqual([{ id: "shr_1", status: "QUEUED", candidates: "[]" }]);
  await db.destroy();
});

test("INSERT … RETURNING reads the inserted row back", async () => {
  const db = await openDatabase(":memory:");
  const row = await db
    .insertInto("shares")
    .values({ id: "shr_2", input_image: new Uint8Array([1, 2, 3]) })
    .returning(["id", "input_image", "created_at"])
    .executeTakeFirstOrThrow();

  expect(row.id).toBe("shr_2");
  expect(row.input_image).toEqual(new Uint8Array([1, 2, 3]));
  expect(row.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  await db.destroy();
});

test("deleting a Share deletes its Additions", async () => {
  const db = await openDatabase(":memory:");
  await db.insertInto("shares").values({ id: "shr_3" }).execute();
  await db
    .insertInto("additions")
    .values({
      id: "add_1",
      share_id: "shr_3",
      tmdb_id: 693134,
      media_type: "MOVIE",
      target: "SEERR",
      status: "REQUESTED",
    })
    .execute();

  await db.deleteFrom("shares").where("id", "=", "shr_3").execute();

  expect(await db.selectFrom("additions").selectAll().execute()).toEqual([]);
  await db.destroy();
});

test("a file database runs in WAL mode and migrates only once", async () => {
  const dir = mkdtempSync(join(tmpdir(), "spotarr-"));
  try {
    const path = join(dir, "spotarr.db");
    await (await openDatabase(path)).destroy();
    const db = await openDatabase(path);

    const { rows } = await sql<{ journal_mode: string }>`PRAGMA journal_mode`.execute(db);
    expect(rows[0]?.journal_mode).toBe("wal");
    const applied = await sql<{ name: string }>`SELECT name FROM kysely_migration`.execute(db);
    expect(applied.rows.map((r) => r.name)).toEqual([
      "2026-10-12-initial",
      "2026-10-12-settings-document",
      "2026-10-12T1400-frames",
      "2026-10-12T1800-llm-cost",
      "2026-10-12T1900-webhooks",
      "2026-10-12T2000-auto-add",
      "2026-10-13T1700-effort",
      "2026-10-13T1900-hint",
      "2026-10-14T0900-auto-add-rules",
      "2026-10-15T1000-library-state-from-additions",
      "2026-10-17T1000-rule-action",
      "2026-10-18T1500-drop-webhooks",
      "2026-12-26T1100-search",
      "2026-12-26T1200-again",
      "2026-12-26T1500-llm-pause",
      "2026-12-26T1800-instagram-messages",
      "2026-12-29T1500-timeouts",
      "2026-12-31T2100-instagram-replies",
      "2026-12-31T2330-instagram-lists",
    ]);
    await db.destroy();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the migration indexes the Shares already there", async () => {
  const db = await openDatabase(":memory:");
  for (const trigger of ["insert", "update", "delete"]) {
    await sql`DROP TRIGGER ${sql.ref(`shares_search_${trigger}`)}`.execute(db);
  }
  await sql`DROP TABLE shares_search`.execute(db);
  await db.insertInto("shares").values({ id: "shr_1", input_text: "à voir : Amélie" }).execute();

  await upSearch(db);

  const { rows } = await sql`
    SELECT share_id FROM shares_search WHERE shares_search MATCH 'amelie'`.execute(db);
  expect(rows).toEqual([{ share_id: "shr_1" }]);
});
