#!/bin/sh
# Starts Spotarr, with Tailscale beside it to open /instagram, and nothing else, to the internet.

# Restarted if it stops: Spotarr works without it, only the Instagram messages need it.
# In userspace, it needs no privilege from Home Assistant. /data keeps its sign-in.
keep_tailscale_running() {
  while true; do
    tailscaled --tun=userspace-networking --statedir=/data/tailscale --no-logs-no-support >/dev/null 2>&1
    echo "Tailscale stopped, starting it again"
    sleep 5
  done
}

open_instagram() {
  # The first time, prints the link to sign in with, and waits.
  until tailscale up --hostname=spotarr; do sleep 5; done
  # Fails until Funnel is allowed in the Tailscale account, and says how.
  until tailscale funnel --bg --set-path=/instagram http://127.0.0.1:3000/instagram; do sleep 60; done
}

keep_tailscale_running &
open_instagram &
exec bun src/index.ts
