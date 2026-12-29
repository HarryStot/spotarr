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

Meta needs an HTTPS address open to the internet, for `/instagram` and nothing else. With a Cloudflare tunnel, add a public hostname with the path `^/instagram/`, pointing to `http://<Home Assistant's address>:3838`. Then, in the Meta app, change the webhook's callback URL and the privacy policy URL to the new address.
