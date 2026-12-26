import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { extractAudio } from "../../../integrations/ffmpeg/audio";
import { extractFrames, type Frame } from "../../../integrations/ffmpeg/frames";
import { downloadVideo, type PostComment } from "../../../integrations/ytdlp/ytdlp";
import type { Settings } from "../../settings/schema";

// What watching a video gives.
export type Footage = { frames: Frame[]; audio?: Uint8Array };

// A shared video, not downloaded yet: its caption alone may name the film.
export type Video = {
  kind: "video";
  caption?: string;
  author?: string;
  comments?: PostComment[];
  watch: () => Promise<Footage>;
};

// Downloads a shared video: a few frames and its sound for the LLM.
// Everything happens in a temporary folder, deleted at the end: no video is kept.
export async function watchVideo(
  url: string,
  extraction: Settings["extraction"],
): Promise<Footage> {
  const dir = await mkdtemp(join(tmpdir(), "spotarr-"));
  try {
    const video = await downloadVideo(url, dir, extraction.maxVideoMb);
    const [frames, audio] = await Promise.all([
      extractFrames(video, extraction.framesPerVideo),
      extractAudio(video),
    ]);
    return { frames, audio };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
