import { useMutation } from "@connectrpc/connect-query";
import { type GetRefractSortResponse, RefractSortStep, SpotarrService } from "@spotarr/contract";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ListChecks } from "lucide-react";
import { Progress } from "../../components/lists/progress";
import { SortPreview } from "../../components/lists/sort-preview";
import { refractSortQuery } from "../../queries/refract";

export const Route = createFileRoute("/_app/lists")({ component: ListsPage });

// Sorts the Refract library into lists: find the lists, check them, start.
function ListsPage() {
  const { data, error } = useQuery(refractSortQuery());
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: refractSortQuery().queryKey });
  const prepare = useMutation(SpotarrService.method.prepareRefractSort, { onSuccess: refresh });
  const start = useMutation(SpotarrService.method.startRefractSort, { onSuccess: refresh });
  const stop = useMutation(SpotarrService.method.stopRefractSort);
  const failure = error ?? prepare.error ?? start.error ?? stop.error;

  const findButton = (label: string) => (
    <button
      type="button"
      onClick={() => {
        stop.reset();
        prepare.mutate({});
      }}
      disabled={prepare.isPending}
      className="flex h-11 items-center gap-2 self-start rounded-md bg-accent px-5 font-medium text-accent-text disabled:opacity-50"
    >
      <ListChecks aria-hidden className="size-5" />
      {label}
    </button>
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">Lists</h1>
        <p className="mt-1 text-text-muted">
          Sort your Refract movies and TV shows into lists. Titles already in a list are left alone.
        </p>
      </div>
      {failure && <p className="text-status-error">{failure.message}</p>}

      {data?.step === RefractSortStep.IDLE && (
        <>
          <p className="max-w-2xl text-sm text-text-muted">
            Each title goes in the lists of its tags, chosen in{" "}
            <Link to="/settings" className="font-medium text-accent hover:underline">
              Settings
            </Link>
            . Without such a tag, it goes in the list of its main genre. You check the result before
            anything changes on Refract.
          </p>
          {findButton("Find lists for my titles")}
        </>
      )}
      {data?.step === RefractSortStep.PREPARING && (
        <Progress label="Reading your titles" done={data.done} total={data.total} />
      )}
      {data?.step === RefractSortStep.READY && (
        <SortPreview
          titles={data.titles}
          alreadySorted={data.alreadySorted}
          starting={start.isPending}
          onLookAgain={() => prepare.mutate({})}
          onStart={(skippedLists, skippedRefractIds) =>
            start.mutate({ skippedLists, skippedRefractIds })
          }
        />
      )}
      {data?.step === RefractSortStep.SORTING && (
        <>
          <Progress label="Sorting your titles" done={data.done} total={data.total} />
          <p className="max-w-2xl text-sm text-text-muted">
            Refract takes few changes a minute, so a big library needs a while, with pauses. You can
            close this page: it goes on.
          </p>
          <button
            type="button"
            onClick={() => stop.mutate({})}
            disabled={stop.isPending || stop.isSuccess}
            className="h-10 self-start rounded-md border border-border px-4 text-sm font-medium hover:bg-text/8 disabled:opacity-50"
          >
            {stop.isSuccess ? "Stopping…" : "Stop"}
          </button>
        </>
      )}
      {data?.step === RefractSortStep.DONE && (
        <>
          <p>{doneText(data)}</p>
          {findButton("Look again")}
        </>
      )}
      {data?.step === RefractSortStep.FAILED && (
        <>
          <p className="text-status-error">{data.error}</p>
          <p className="text-sm text-text-muted">
            What is sorted stays sorted. Trying again goes on with the rest.
          </p>
          {findButton("Try again")}
        </>
      )}
    </div>
  );
}

function doneText({ done, total }: GetRefractSortResponse): string {
  if (done < total) return `Stopped: ${done} of ${total} titles are in their lists.`;
  return done === 1 ? "Done: 1 title is in its lists." : `Done: ${done} titles are in their lists.`;
}
