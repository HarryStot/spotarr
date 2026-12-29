# Spotarr

## Start

1. Start the app. Its **Log** tab prints the API token at every start.
2. Open the web UI, `http://homeassistant.local:3838`, and paste the token.
3. In Settings, add your API keys. On the phone, use the same address in the Shortcut.

## Bring your data from another Spotarr

The keys, the history and the frames are all in Spotarr's data folder.

1. Stop both Spotarrs, so that neither writes to the database.
2. With a file sharing app (Samba share, for example), open the apps' configuration folder, then the one whose name ends in `_spotarr`.
3. Replace what it holds with the content of the old data folder: `spotarr.db`, and everything next to it.
4. Start the app. The API token is the old one.

Leave the old Spotarr stopped: both would otherwise work on the same Shares.

That folder holds your keys: whoever can open it can read them. They are in Home Assistant's backups too.

## Instagram messages

Meta needs an HTTPS address open to the internet. The app has its own Tailscale, which opens `/instagram` and nothing else. Without a sign-in, Spotarr works all the same, except for these messages.

1. In the [Tailscale admin console](https://login.tailscale.com/admin/dns), turn on MagicDNS and HTTPS certificates.
2. Open the app's **Log** tab and the `login.tailscale.com` link it shows, and sign in. Spotarr joins your network as `spotarr`.
3. If the log then says Funnel is not enabled, open the link it gives. The app tries again every minute.
4. The log ends with the public address, such as `https://spotarr.example.ts.net/instagram`.
5. In the [machines list](https://login.tailscale.com/admin/machines), `spotarr` → ⋯ → Disable key expiry. Otherwise, the messages stop after some months, until you sign in again.
6. In the Meta app, set the webhook's callback URL to that address followed by `/webhook`, and the privacy policy URL to that address followed by `/privacy`.

The sign-in is kept across restarts, updates and backups.

Once signed in, your own Tailscale devices also open Spotarr from anywhere, at `http://spotarr:3000`. The Shortcut can use that address.
