import { useMutation } from "@connectrpc/connect-query";
import { SpotarrService } from "@spotarr/contract";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { type Shared, shareInputOf } from "../../lib/shared";

// Where Android's share sheet lands (the manifest's share_target). What was
// shared is sent at once, then the Share's page replaces this one, so that
// going back does not send it again.
export const Route = createFileRoute("/_app/share")({
  // The router reads "2012" as a number: a shared title may be one.
  validateSearch: (search: Record<string, unknown>): Shared => ({
    title: textOf(search.title),
    text: textOf(search.text),
    url: textOf(search.url),
  }),
  component: SharePage,
});

function textOf(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return String(value);
}

function SharePage() {
  const input = shareInputOf(Route.useSearch());
  const navigate = useNavigate();
  const sent = useRef(false);
  const create = useMutation(SpotarrService.method.createShare, {
    onSuccess: ({ share }) => {
      if (!share) return;
      navigate({ to: "/shares/$shareId", params: { shareId: share.id }, replace: true });
    },
  });

  // Once, even when React runs the effect twice (its strict mode, under pnpm dev).
  useEffect(() => {
    if (!input || sent.current) return;
    sent.current = true;
    create.mutate(input);
  });

  if (!input) return <p className="text-text-muted">Nothing to identify was shared.</p>;
  if (create.error) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-status-error">Not sent to Spotarr: {create.error.rawMessage}</p>
        <button
          type="button"
          onClick={() => create.mutate(input)}
          className="h-10 rounded-md bg-accent px-5 text-sm font-medium text-accent-text"
        >
          Try again
        </button>
        <Link to="/" className="text-sm text-text-muted underline">
          Go to the History
        </Link>
      </div>
    );
  }
  return <p className="text-text-muted">Sending to Spotarr…</p>;
}
