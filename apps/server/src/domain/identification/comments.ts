import type { PostComment } from "../../integrations/ytdlp/ytdlp";

const MAX_COMMENTS = 30;
const MAX_LENGTH = 200;

// The comments worth the LLM's reading, one per line: the post's author's
// first, then the most liked. Those without a word ("😍😍") are left out. No
// one's name is sent. Undefined when none is left.
export function commentsText(comments: PostComment[] = []): string | undefined {
  const worded = comments.filter((comment) => /[\p{L}\p{N}]/u.test(comment.text));
  worded.sort((a, b) => Number(b.byAuthor) - Number(a.byAuthor) || b.likes - a.likes);
  const lines = worded.slice(0, MAX_COMMENTS).map(({ text, likes, byAuthor }) => {
    const who = byAuthor ? "the post's author" : `${likes} likes`;
    return `- (${who}) ${text.replace(/\s+/g, " ").slice(0, MAX_LENGTH)}`;
  });
  return lines.length > 0 ? lines.join("\n") : undefined;
}

// What the post's author wrote under it: as good as the caption.
export function authorsWords(comments: PostComment[] = []): string {
  return comments
    .filter((comment) => comment.byAuthor)
    .map((comment) => comment.text)
    .join("\n");
}
