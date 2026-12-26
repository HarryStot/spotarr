// What a link points to, whatever its form: the same for every link to one
// post. Apps add a token to each shared link (Instagram's `igsh`), so two shares
// of one reel never have the same address.
export function linkKey(link: string): string {
  const url = new URL(link);
  const host = url.hostname.replace(/^(www|m)\./, "");

  // /reel/<code>, /reels/<code>, /p/<code>, also under /<author>/. A picture of
  // a carousel (img_index) is its own link: it names the work the person meant.
  const instagram = url.pathname.match(/\/(?:reels?|p|tv)\/([\w-]+)/)?.[1];
  if (host === "instagram.com" && instagram) {
    return `instagram:${instagram}:${url.searchParams.get("img_index") ?? ""}`;
  }
  const tiktok = url.pathname.match(/\/(?:video|photo)\/(\d+)/)?.[1];
  if (host === "tiktok.com" && tiktok) return `tiktok:${tiktok}`;
  const youtube = youtubeId(host, url);
  if (youtube) return `youtube:${youtube}`;

  // Any other page: its address, without what only tells who shared it.
  for (const name of [...url.searchParams.keys()]) {
    if (/^(utm_.*|fbclid|gclid|igsh|igshid|si)$/.test(name)) url.searchParams.delete(name);
  }
  url.searchParams.sort();
  return `${host}${url.pathname.replace(/\/$/, "")}?${url.searchParams}`;
}

function youtubeId(host: string, url: URL): string | undefined {
  if (host === "youtu.be") return url.pathname.slice(1) || undefined;
  if (host !== "youtube.com") return undefined;
  return url.searchParams.get("v") ?? url.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]+)/)?.[1];
}
