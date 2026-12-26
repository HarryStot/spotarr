import { expect, test } from "bun:test";
import { linkKey } from "./link-key";

const same = (...links: string[]) => expect(new Set(links.map(linkKey)).size).toBe(1);

test("every link to one reel is the same", () => {
  same(
    "https://www.instagram.com/reel/DdmFkS8I7ta/?igsh=abc",
    "https://www.instagram.com/reel/DdmFkS8I7ta/?igsh=xyz&utm_source=qr",
    "https://instagram.com/reels/DdmFkS8I7ta",
    "https://www.instagram.com/some.author/reel/DdmFkS8I7ta/",
    "https://www.instagram.com/p/DdmFkS8I7ta/",
  );
});

test("two pictures of one carousel are two links", () => {
  expect(linkKey("https://www.instagram.com/p/DeMojWljSKo/?img_index=8")).not.toBe(
    linkKey("https://www.instagram.com/p/DeMojWljSKo/?img_index=2"),
  );
});

test("Instagram's codes are case-sensitive", () => {
  expect(linkKey("https://www.instagram.com/reel/abc/")).not.toBe(
    linkKey("https://www.instagram.com/reel/ABC/"),
  );
});

test("TikTok and YouTube links are known by their video", () => {
  same(
    "https://www.tiktok.com/@a/video/7300000000000000000?_t=1",
    "https://m.tiktok.com/@b/video/7300000000000000000",
  );
  same(
    "https://www.youtube.com/watch?v=abc_-123&t=5",
    "https://youtu.be/abc_-123?si=zz",
    "https://youtube.com/shorts/abc_-123",
  );
});

test("any other page keeps its address, without the trackers", () => {
  same("https://a.test/film/?id=2&utm_source=x#top", "https://www.a.test/film?id=2&fbclid=y");
  expect(linkKey("https://a.test/film?id=2")).not.toBe(linkKey("https://a.test/film?id=3"));
});

test("a post's file sent by message is known by its id, not its signature", () => {
  const file = "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=181&signature=";
  same(`${file}a`, `${file}b`);
  expect(linkKey(`${file}a`)).not.toBe(linkKey(`${file}a`.replace("181", "182")));
});
