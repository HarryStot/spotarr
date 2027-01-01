import { useMutation } from "@connectrpc/connect-query";
import { SpotarrService } from "@spotarr/contract";
import { useMutation as useAnyMutation } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { forgetSharedPictures, sharedPictures } from "../../lib/pictures";
import { type Shared, shareInputOf } from "../../lib/shared";

// Where Android's share sheet lands (the manifest's share_target), through the
// service worker. What was shared is sent at once, then the Share's page
// replaces this one, so that going back does not send it again.
export const Route = createFileRoute("/_app/share")({
  // The router reads "2012" as a number: a shared title may be one.
  validateSearch: (search: Record<string, unknown>): Shared & { pictures?: number } => ({
    title: textOf(search.title),
    text: textOf(search.text),
    url: textOf(search.url),
    pictures: Number(search.pictures) || undefined,
  }),
  component: SharePage,
});

function textOf(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return String(value);
}

function SharePage() {
  const { pictures, ...shared } = Route.useSearch();
  const input = shareInputOf(shared);
  const navigate = useNavigate();
  const sent = useRef(false);
  const create = useMutation(SpotarrService.method.createShare);

  // One Share, or one for each picture: the History then shows them all.
  const send = useAnyMutation({
    mutationFn: async () => {
      if (!pictures) return input ? [await create.mutateAsync(input)] : [];
      const answers = [];
      for (const image of await sharedPictures()) {
        answers.push(await create.mutateAsync({ image, text: shared.text }));
      }
      await forgetSharedPictures();
      return answers;
    },
    onSuccess: (answers) => {
      const share = answers[0]?.share;
      if (!share) return;
      if (answers.length > 1) navigate({ to: "/", replace: true });
      else navigate({ to: "/shares/$shareId", params: { shareId: share.id }, replace: true });
    },
  });

  // Once, even when React runs the effect twice (its strict mode, under pnpm dev).
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    send.mutate();
  });

  if (send.error) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-status-error">Not sent to ClipCue: {send.error.message}</p>
        <button
          type="button"
          onClick={() => send.mutate()}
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
  // Nothing came, or its pictures were already sent (the page was reloaded).
  if (send.data?.length === 0) {
    return <p className="text-text-muted">Nothing to identify was shared.</p>;
  }
  return <p className="text-text-muted">Sending to ClipCue…</p>;
}
