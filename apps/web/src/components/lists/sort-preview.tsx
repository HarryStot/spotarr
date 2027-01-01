import type { RefractSortTitle } from "@spotarr/contract";
import { useState } from "react";
import { countKept, groupsByList } from "../../lib/refract-sort";

// What would go where, list by list. Unticking a list or a title leaves it out.
export function SortPreview({
  titles,
  alreadySorted,
  starting,
  onLookAgain,
  onStart,
}: {
  titles: RefractSortTitle[];
  alreadySorted: number;
  starting: boolean;
  onLookAgain: () => void;
  onStart: (skippedLists: string[], skippedRefractIds: string[]) => void;
}) {
  const [skippedLists, setSkippedLists] = useState<string[]>([]);
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const groups = groupsByList(titles);
  const withoutList = titles.filter((title) => title.lists.length === 0);
  const kept = countKept(titles, skippedLists, skippedIds);

  return (
    <>
      <p className="text-text-muted">
        {alreadySorted} already in a list, left alone. {titles.length} to sort.{" "}
        {/* After choosing other tags in the settings, or changing lists on Refract. */}
        <button
          type="button"
          onClick={onLookAgain}
          className="font-medium text-accent hover:underline"
        >
          Look again
        </button>
      </p>
      {groups.length > 0 && (
        <>
          <p className="max-w-2xl text-sm text-text-muted">
            Untick what you don't want. A list Refract doesn't have yet is created, private.
          </p>
          <ul className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
            {groups.map(({ list, titles }) => {
              const isKept = !skippedLists.includes(list);
              return (
                <li
                  key={list}
                  className="rounded-xl border border-border bg-surface-raised px-4 py-2"
                >
                  <label className="flex min-h-11 items-center gap-3 font-medium">
                    <input
                      type="checkbox"
                      checked={isKept}
                      onChange={() => setSkippedLists(toggled(skippedLists, list))}
                      className="size-5 shrink-0 accent-accent"
                    />
                    <span className="min-w-0 flex-1 break-words">{list}</span>
                    <span className="text-sm text-text-muted tabular-nums">{titles.length}</span>
                  </label>
                  {isKept && (
                    <details className="text-sm">
                      <summary className="cursor-pointer py-2 text-text-muted">
                        See the titles
                      </summary>
                      <ul className="max-h-80 overflow-y-auto pb-2">
                        {titles.map((title) => (
                          <li key={title.refractId}>
                            <label className="flex min-h-9 items-center gap-3">
                              <input
                                type="checkbox"
                                checked={!skippedIds.includes(title.refractId)}
                                onChange={() => setSkippedIds(toggled(skippedIds, title.refractId))}
                                className="size-4 shrink-0 accent-accent"
                              />
                              <TitleName title={title} />
                            </label>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {withoutList.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer py-2 text-text-muted">
            {withoutList.length} without a list: no known tag or genre
          </summary>
          <ul className="flex flex-col gap-1">
            {withoutList.map((title) => (
              <li key={title.refractId}>
                <TitleName title={title} />
              </li>
            ))}
          </ul>
        </details>
      )}
      {groups.length === 0 ? (
        <p>Nothing to sort.</p>
      ) : (
        <div className="sticky bottom-floating">
          <button
            type="button"
            onClick={() => onStart(skippedLists, skippedIds)}
            disabled={starting || kept === 0}
            className="h-11 rounded-md bg-accent px-5 font-medium text-accent-text shadow-lg disabled:opacity-50"
          >
            {kept === 1 ? "Sort 1 title on Refract" : `Sort ${kept} titles on Refract`}
          </button>
        </div>
      )}
    </>
  );
}

function TitleName({ title: { title, year } }: { title: RefractSortTitle }) {
  return (
    <span className="min-w-0 break-words">
      {title}
      {year && <span className="text-text-muted"> ({year})</span>}
    </span>
  );
}

// The list without the value when it has it, with it otherwise.
function toggled(values: string[], value: string): string[] {
  return values.includes(value) ? values.filter((other) => other !== value) : [...values, value];
}
