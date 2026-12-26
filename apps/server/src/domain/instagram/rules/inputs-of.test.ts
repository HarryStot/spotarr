import { expect, test } from "bun:test";
import { inputsOf } from "./inputs-of";

const file = "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=181&signature=x";

test("a shared reel gives its link and its caption, whatever Meta calls them", () => {
  const reel = "https://www.instagram.com/reel/abc/";
  expect(
    inputsOf({ id: "m", shares: { data: [{ url: reel, description: "Heat (1995)" }] } }),
  ).toEqual([{ url: reel, text: "Heat (1995)" }]);
  expect(inputsOf({ id: "m", message: reel, shares: { data: [{ link: file }] } })).toEqual([
    { url: file, text: undefined },
  ]);
});

test("a shared reel without a link still gives its caption", () => {
  expect(inputsOf({ id: "m", shares: { data: [{ name: "Heat (1995)" }] } })).toEqual([
    { text: "Heat (1995)" },
  ]);
});

test("a picture and a video sent as such", () => {
  expect(inputsOf({ id: "m", attachments: { data: [{ image_data: { url: file } }] } })).toEqual([
    { pictureUrl: file },
  ]);
  expect(inputsOf({ id: "m", attachments: { data: [{ video_data: { url: file } }] } })).toEqual([
    { url: file },
  ]);
});

test("words are a link or a title", () => {
  expect(inputsOf({ id: "m", message: "Regarde https://youtu.be/abc !" })).toEqual([
    { url: "https://youtu.be/abc" },
  ]);
  expect(inputsOf({ id: "m", message: " Interstellar " })).toEqual([{ text: "Interstellar" }]);
});

test("nothing Meta lets read gives nothing", () => {
  expect(inputsOf({ id: "m", message: "" })).toEqual([]);
  expect(inputsOf({ id: "m", shares: { data: [{}] } })).toEqual([]);
});
