import { expect, test } from "bun:test";
import { inputsOf } from "./inputs-of";

const file = "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=181&signature=x";

test("a shared reel gives its link and its caption", () => {
  const url = "https://www.instagram.com/reel/abc/";
  const reel = { type: "ig_reel", payload: { url, title: "Heat (1995)" } };
  expect(inputsOf({ mid: "m", attachments: [reel] })).toEqual([{ url, text: "Heat (1995)" }]);
});

test("a shared reel without a link still gives its caption", () => {
  const reel = { type: "ig_reel", payload: { title: "Heat (1995)" } };
  expect(inputsOf({ mid: "m", attachments: [reel] })).toEqual([{ text: "Heat (1995)" }]);
});

test("a picture and a video sent as such", () => {
  const sent = (type: string) =>
    inputsOf({ mid: "m", attachments: [{ type, payload: { url: file } }] });
  expect(sent("image")).toEqual([{ pictureUrl: file }]);
  expect(sent("video")).toEqual([{ url: file, text: undefined }]);
  expect(sent("audio")).toEqual([]);
});

test("words are a link or a title", () => {
  expect(inputsOf({ mid: "m", text: "Regarde https://youtu.be/abc !" })).toEqual([
    { url: "https://youtu.be/abc" },
  ]);
  expect(inputsOf({ mid: "m", text: " Interstellar " })).toEqual([{ text: "Interstellar" }]);
});

test("nothing to read gives nothing", () => {
  expect(inputsOf({ mid: "m", text: "" })).toEqual([]);
  expect(inputsOf({ mid: "m", attachments: [{ type: "ig_reel" }] })).toEqual([]);
});
