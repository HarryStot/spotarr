// Where the service worker (public/sw.js) leaves the pictures Android shares.
const PICTURES = "shared-pictures";

// Wide enough to read a screenshot's text. The server takes 4 MB at most.
const MAX_WIDTH = 1080;

// The pictures just shared, as JPEGs ready to send.
export async function sharedPictures(): Promise<Uint8Array[]> {
  const cache = await caches.open(PICTURES);
  const pictures: Uint8Array[] = [];
  for (const request of await cache.keys()) {
    const picture = await cache.match(request);
    if (picture) pictures.push(await toJpeg(await picture.blob()));
  }
  return pictures;
}

// Once they are sent.
export async function forgetSharedPictures(): Promise<void> {
  await caches.delete(PICTURES);
}

async function toJpeg(picture: Blob): Promise<Uint8Array> {
  const bitmap = await createImageBitmap(picture);
  const scale = Math.min(1, MAX_WIDTH / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!jpeg) throw new Error("this picture could not be read");
  return new Uint8Array(await jpeg.arrayBuffer());
}
