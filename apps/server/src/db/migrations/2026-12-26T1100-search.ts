import { type Kysely, sql } from "kysely";

// The text the History's search looks in, one row per Share, in SQLite's
// full-text index. `remove_diacritics` makes "francais" find "français"; the
// prefix index makes "inter" find "Interstellar" fast.
//
// Triggers keep it in step with `shares`, so no write can forget it.
// biome-ignore lint/suspicious/noExplicitAny: migrations see the schema as it was
export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    CREATE VIRTUAL TABLE shares_search USING fts5(
      share_id UNINDEXED,
      content,
      tokenize = 'unicode61 remove_diacritics 2',
      prefix = '2 3'
    )`.execute(db);

  await sql`
    INSERT INTO shares_search (share_id, content)
    SELECT id, ${contentOf("shares")} FROM shares`.execute(db);

  await sql`
    CREATE TRIGGER shares_search_insert AFTER INSERT ON shares BEGIN
      INSERT INTO shares_search (share_id, content) VALUES (new.id, ${contentOf("new")});
    END`.execute(db);
  // Only when a searched column changes: a status change costs nothing.
  await sql`
    CREATE TRIGGER shares_search_update
    AFTER UPDATE OF source, input_url, input_text, clues, candidates ON shares
    WHEN ${contentOf("old")} IS NOT ${contentOf("new")} BEGIN
      UPDATE shares_search SET content = ${contentOf("new")} WHERE share_id = new.id;
    END`.execute(db);
  await sql`
    CREATE TRIGGER shares_search_delete AFTER DELETE ON shares BEGIN
      DELETE FROM shares_search WHERE share_id = old.id;
    END`.execute(db);
}

// The source, the link, the text, the caption, the author, and each Candidate's
// titles, year, genres and keywords. FTS5 splits "œ" from "oe": written as two
// letters here and in searchExpression(), "coeur" finds "cœur".
function contentOf(row: "shares" | "old" | "new") {
  const column = (name: string) => sql.ref(`${row}.${name}`);
  return sql`replace(replace(replace(replace(concat_ws(char(10),
    ${column("source")},
    ${column("input_url")},
    ${column("input_text")},
    json_extract(${column("clues")}, '$.caption'),
    json_extract(${column("clues")}, '$.author'),
    (SELECT group_concat(concat_ws(char(10),
        json_extract(value, '$.title'),
        json_extract(value, '$.localTitle'),
        json_extract(value, '$.originalTitle'),
        json_extract(value, '$.year'),
        (SELECT group_concat(value, char(10)) FROM json_each(candidate.value, '$.genres')),
        (SELECT group_concat(value, char(10)) FROM json_each(candidate.value, '$.keywords'))
      ), char(10)) FROM json_each(${column("candidates")}) AS candidate)
  ), 'œ', 'oe'), 'Œ', 'oe'), 'æ', 'ae'), 'Æ', 'ae')`;
}
