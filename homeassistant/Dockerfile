# The Home Assistant app: ClipCue's image, plus Tailscale. GitHub builds it, not Home Assistant.
ARG SPOTARR_IMAGE
FROM tailscale/tailscale:v1.106.6 AS tailscale

FROM ${SPOTARR_IMAGE}
COPY --from=tailscale /usr/local/bin/tailscale /usr/local/bin/tailscaled /usr/local/bin/
COPY run.sh /run.sh
CMD ["/run.sh"]
