<div align="center">

<img src="apps/web/src/assets/logo.svg" width="96" alt="ClipCue" />

# ClipCue

**Share a link from your iPhone. Get the film.**
A reel, a TikTok, a YouTube video, an article, a film's page on Letterboxd, AlloCiné or Wikipedia: ClipCue finds the movie or TV show it is about, and adds it to your library through Seerr.

A fork of [Spotarr](https://github.com/mathieuletyrant/spotarr), by Mathieu Le Tyrant. Only the name on screen changes: the code, the image and the API still say `spotarr`.

[![Image](https://img.shields.io/badge/ghcr.io-mathieuletyrant%2Fspotarr-e9a020?logo=docker&logoColor=white)](https://github.com/mathieuletyrant/spotarr/pkgs/container/spotarr)
![Bun](https://img.shields.io/badge/Bun-1.4-f6ecdf?logo=bun&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)
[![Umbrel](https://img.shields.io/badge/Umbrel-community%20app%20store-3a2a1f)](https://github.com/mathieuletyrant/umbrel-community-app-store)

<img src="docs/screenshots/history-dark.png" alt="The History page, in dark mode" />

<img src="docs/screenshots/phones.png" width="520" alt="The History in light mode and a Share's page in dark mode, on an iPhone" />

</div>

## ✨ What it does

- 📝 **Reads the caption first.** When it names every film, the video is not even downloaded. A Retry always watches it.
- 🎞️ **Watches and listens.** Otherwise a video (Instagram, TikTok, YouTube…) is downloaded, and an LLM looks at a few frames and hears the sound. The title is often only said out loud.
- 💭 **Reads the comments.** Those that come with an Instagram post go to the LLM too: the title is often only there, under a "movie?". Not the answers folded under a comment, which Instagram keeps for signed-in people.
- ⏳ **Waits when the LLM is overloaded or its limit is reached.** With a free key, the shares over the daily limit are identified on their own the next day, or at once with another model. When it is too slow, a share is tried again three times, 5 to 20 minutes apart.
- 📰 **Reads any page.** A page linking to IMDb or TMDB (Letterboxd, Wikipedia) names its work at once, without the LLM. Any other link (an article, AlloCiné, a photo post, a poster) is read by the LLM: the page's title, description, text and pictures.
- 🎯 **Confirms on TMDB.** It keeps the titles that exist on TMDB, with a poster and a confidence. A video or an article naming three films gives three candidates.
- 🔤 **English title first**, the French one second and both searchable; or any two languages (Settings → Identification).
- 📚 **Knows your library.** Seerr tells what is already there.
- ➕ **Adds in one click**, or on its own: auto add requests a candidate on its own when one of your rules holds (movies or TV shows, a single candidate, confidence, TMDB rating), with a preview of what each rule would have added. A TV show gets season 1 only.
- 📺 **Says where to watch it already**: pick your country and the streaming platforms you subscribe to (Settings → Streaming), and a candidate streaming on one of them links to it, next to a link to your library (Jellyfin, Plex) when the title is there. No need to add what you can already watch.
- ⭐ **Keeps the rest for later.** A rule can put candidates in Seerr's watchlist instead of requesting them: nothing is downloaded, JellyTV shows them, and a title leaves the watchlist once available. Seerr must use Jellyfin or Emby: it hides its own watchlist from Plex accounts.
- 🔗 **Opens a title in another app.** Set an App link (Settings → Connections → App link) and every candidate gets an Open button to its page there. With [Quai](https://quai.stream): `quai://movie/{tmdbId}` for movies, `quai://series/{tvdbId}` for TV shows.
- 🎬 **Fills your Refract watchlist.** With a personal key of [Refract](https://getrefract.app) (Settings → Connections → Refract), a rule or a click puts movies and TV shows on its watchlist, without Seerr. What you already have there shows as watched or in your list, and a click marks a title as watched there. Choose a list for a tag ("christmas" → "XMas") and the titles you add with it go there too. The Lists page sorts what you already have there, by tag then by genre, and leaves alone every title that is in a list.
- 🛋️ **Keeps TV shows in Snug.** With [Snug](https://github.com/mathieuletyrant/snug), a rule (or a click) puts a TV show on Snug's Watchlist instead of Seerr: say, movies to Seerr's watchlist and TV shows to Snug's. Set it in Settings → Connections → Snug with the URL Snug shows in its Settings → Integrations → ClipCue.
- 📺 **Waits for you on the TV.** With Jellyfin, a collection keeps what you spotted, once downloaded and until watched: under Collections, on the Apple TV too.
- 🖥️ **A web UI** for the history, the candidates and the settings, in light and dark.

## 🏠 Install

**On Umbrel**: add [Mathieu's community app store](https://github.com/mathieuletyrant/umbrel-community-app-store) and install Spotarr. Sign in with the default password umbrelOS shows: it is the API token.

**On Home Assistant** (OS or Supervised): Settings → Apps → App store → ⋮ → Repositories, add `https://github.com/HarryStot/spotarr#instagram-dm`, then install ClipCue. Its Documentation tab has the rest, with how to bring your data from another ClipCue.

**With Docker Compose**:

```yaml
services:
  spotarr:
    image: ghcr.io/mathieuletyrant/spotarr:latest
    ports:
      - "3000:3000"
    volumes:
      - ./data:/data
    restart: unless-stopped
```

Run `docker compose up -d`, then open http://localhost:3000. The API token is printed in the logs at every start (`docker compose logs spotarr`), and the UI asks for it once. Optional environment variables: `PORT` (default `3000`), `DATA_DIR` (default `/data`), and `API_TOKEN`, which sets the token instead of generating one.

**Then, in Settings**:
1. Paste an [OpenRouter](https://openrouter.ai) API key (or any OpenAI-compatible API) and a [TMDB](https://www.themoviedb.org/settings/api) read access token.
2. Optional: set Seerr's URL and API key, to add titles from ClipCue and to know what the library already has. Without Seerr, ClipCue still identifies: enough for an app that adds titles itself, like [Quai](https://quai.stream).
3. Optional: in the Jellyfin tab, set Jellyfin's URL, an API key (Dashboard → API Keys) and your user. ClipCue keeps a collection, "Spotted", of the titles added from a Share that Jellyfin has and you have not watched. It shows under Collections, in the browser and in JellyTV.
4. Check that the Status at the top shows everything as Working.

An identification costs about $0.01 with the default model. Settings shows the cost of the last 30 days.

## 📱 Share from the iPhone

[`shortcuts/Spotarr.shortcut`](shortcuts/Spotarr.shortcut) puts **Spotarr** in the share sheet for links: share one, and a notification says "Sent to Spotarr", or shows Spotarr's error.

1. Open the file on the iPhone (AirDrop it, or open it from GitHub), or on a Mac signed in to the same iCloud account.
2. Add it, then edit it (Shortcuts → Spotarr → ⋯): in the second Text action, replace `PASTE-YOUR-API-TOKEN-HERE` with the API token (Settings → Access → Copy). The first one is Spotarr's address, `http://umbrel.local:3838` on Umbrel.
3. In any app, Share → More → Spotarr. The link shows up in the History.

**From outside home, through Cloudflare Access** (ClipCue itself needs nothing more):

1. In the Cloudflare tunnel, add a public hostname, e.g. `spotarr.example.com`, pointing to the Umbrel's address on port `3838`.
2. In Zero Trust → Access, add an application for that hostname, with two policies. The first is **Service Auth** with a new service token: copy its Client ID and Client Secret, since the secret is shown once. The second is **Allow**, with your email, for the web UI in a browser.
3. In the Shortcut, set the first Text action to `https://spotarr.example.com`, and paste the Client ID and Client Secret into the third and fourth. Then it works at home and away. Left empty, the headers are sent empty, which is fine at home.

If Cloudflare refuses the call, the notification shows its answer instead of "Sent to Spotarr".

The file holds no secret, so it can be shared; once imported, it keeps your token in plain text, so do not share that copy. It is generated by `bun shortcuts/build.ts` (macOS only, signs it with `shortcuts sign`).

<details>
<summary>Build it by hand instead</summary>

New Shortcut, ⓘ → Show in Share Sheet, receiving URLs. Then these actions:

1. **Get Contents of URL**: `http://umbrel.local:3838/api/spotarr.v1.SpotarrService/CreateShare`, method POST.
   - Headers: `Authorization` = `Bearer <your API token>`. Through Cloudflare, also `CF-Access-Client-Id` and `CF-Access-Client-Secret`.
   - Request body: JSON, with one text field `url` = Shortcut Input.
2. **Get Dictionary Value** `share` in Contents of URL.
3. **If** Dictionary Value has any value: **Show Notification** "Sent to Spotarr".
4. **Otherwise**: **Show Notification** "Not sent to Spotarr", with Contents of URL as its body.

</details>

## 🤖 Share from Android

The web UI, once installed, is in Android's share sheet: nothing else to set up.

1. Serve ClipCue over HTTPS: Android only installs a web app from a secure address. With [Tailscale](https://tailscale.com), `tailscale serve --bg 3000` on the machine running ClipCue is enough, at home and away.
2. Open that address in Chrome, sign in, then ⋮ → Add to Home screen → Install.
3. In any app, Share → ClipCue. The Share's page opens and follows the Identification.

A newly installed app can take a minute to show up in the share sheet. A text without a link ("Interstellar (2014)") can be shared too, and so can a screenshot: of the comment naming the film, a story, a conversation or a list.

## 📨 Send reels by Instagram message

ClipCue can have an Instagram account of its own: send it a reel, like to a friend, and it answers with the titles, where to watch them and what you already have. With Refract set, buttons under the reply add titles to its list; answering `add 2`, `add all` or `watched 1` works too; quote a list to answer an older one. Meta sends each message to ClipCue, signed, so one address of ClipCue must be open to the internet. Only your own messages are read. The phone's share menu does the same without any of this.

1. Create a second Instagram account and make it professional (Creator or Business). In its settings: Messages and story replies → Message controls → Connected tools → Allow access to messages.
2. On [developers.facebook.com](https://developers.facebook.com/apps), create an app with the use case "Manage messaging & content on Instagram", in your business portfolio.
3. Use cases → Customize → API setup with Unified login. Create a configuration: a system user access token that never expires, that Instagram account, and the permissions `instagram_basic` and `instagram_manage_messages`.
4. Generate access tokens → Add account → invite that Instagram account as a tester, accept on instagram.com (Settings → Website permissions → Apps and websites → Tester invites), then Generate token. Meta shows it once.
5. App roles → Roles → Add people → Instagram Tester: invite the account you send from too, and accept the same way from that account.
6. In ClipCue, Settings → Connections → Instagram: paste the token, your own username, and the app secret (Meta: App settings → Basic).
7. Open `/instagram` to the internet, over HTTPS, and nothing else. With Tailscale, where 3000 is ClipCue's port: `tailscale funnel --bg --https=8443 --set-path=/instagram http://127.0.0.1:3000/instagram`.
8. In the Meta app, configure the webhooks: the callback URL is that address followed by `/instagram/webhook`, the verify token is in ClipCue's settings, and the field to turn on is `messages`.
9. Meta sends nothing until the app is published: App settings → Basic → privacy policy URL, that address followed by `/instagram/privacy`, then Publish.
10. Open ClipCue's Status: it turns the messages on, and says whether Instagram works.

Your first message may wait in that account's requests: accept it.

## 💬 Ask an AI assistant

ClipCue answers MCP (Model Context Protocol) clients at `/mcp`, with three read-only tools: `list_shares`, the History, filterable by genre, keyword, text and Summary, each Candidate with its TMDB genres, keywords, rating, overview and whether it was added; `list_genres`, the genres the filter accepts; and `list_keywords`, the TMDB keywords it accepts ("based on novel or book"). An assistant like Claude can then pick "a comedy for tonight" among what you shared.

Give your MCP client the MCP URL from ClipCue's Settings → Access (`http://umbrel.local:3838/mcp?token=…` on Umbrel). The token is in the URL because some MCP clients send no header of ours; it only reads, and the API refuses it. Regenerate it there if it leaks: the old URL stops working at once.

## 🔌 Use it from another app

Another app can use ClipCue as its identification tool, with the API token (Settings → Access) in `Authorization: Bearer …`. Each call is a JSON `POST` to `/api/spotarr.v1.SpotarrService/<Name>`:

- `CreateShare` with a `url` sends a link and answers at once (add its caption as `text` when you have it: it may be enough, and it is used when the link cannot be read); `GetShare` with its `id` says when the Identification ends, and what it found.
- `ListCandidates` gives the whole history in one light answer: every title found, once each, with the Share it comes from, then the Shares that found nothing or are still identifying.
- `RetryIdentification` and `DeleteShare` do what the Share's page does.

Seerr is not needed for this: the app adds the titles itself.

## 🛠️ Develop

```
pnpm install --frozen-lockfile
pnpm dev:setup   # once: fills ./data from .env and prints the API token
pnpm dev         # the service on :3000, the web UI on http://localhost:5173
pnpm check       # the whole gate: lint, contract, generated code, types, tests
```

Needs [pnpm](https://pnpm.io) (its version comes from `package.json`), [Bun](https://bun.sh) (`.bun-version`), and `brew install ffmpeg yt-dlp`. `pnpm check` enforces the conventions (Biome with the plugins in `lint/`), [AGENTS.md](AGENTS.md) holds what no check can, and the vocabulary is in [GLOSSARY.md](GLOSSARY.md).

| Path | Role |
| --- | --- |
| 📜 `packages/contract` | Protobuf contract of the API, generated TypeScript |
| 🎨 `packages/design-tokens` | Design tokens, generated CSS variables |
| ⚙️ `apps/server` | The service: Hono on Bun, Connect-RPC, SQLite |
| 🖥️ `apps/web` | The web UI: React, TanStack Router and Query, Tailwind |
| 📱 `shortcuts` | The iOS Shortcut and the script that builds it |
| 🧭 `docs/adr` | Architecture decisions |

Three documented workarounds: Connect-RPC is mounted inside Hono through a small adapter ([ADR 0001](docs/adr/0001-connect-rpc-mounted-in-hono.md)), Kysely talks to `bun:sqlite` through an in-house dialect ([ADR 0002](docs/adr/0002-kysely-over-bun-sqlite-with-custom-dialect.md)), and an Instagram photo post, which yt-dlp cannot read, is read from the Open Graph tags of its public page (`apps/server/src/integrations/instagram/post.ts`): its caption, its author and its first picture only.

Roadmap: [milestones](https://github.com/mathieuletyrant/spotarr/milestones) and the [project board](https://github.com/users/mathieuletyrant/projects/1).

## 📄 License

[MIT](LICENSE).
