import { useMutation } from "@connectrpc/connect-query";
import { type RefractTagList, SpotarrService } from "@spotarr/contract";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, X } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import { refractListOptionsQuery } from "../../queries/refract";
import { settingsQuery } from "../../queries/settings";
import { useToast } from "../toast";
import { inputClass, SubHeading } from "./fields";

type TagList = Pick<RefractTagList, "keyword" | "list">;

// Which Refract list the titles with a tag go in. Saved at each click, outside
// the Settings form: a list of pairs is not one of its text fields.
export function RefractLists() {
  const { data } = useQuery(settingsQuery());
  const queryClient = useQueryClient();
  const toast = useToast();
  const save = useMutation(SpotarrService.method.updateSettings, {
    onSuccess: async () => {
      toast("Lists saved");
      await queryClient.invalidateQueries({ queryKey: settingsQuery().queryKey });
    },
  });
  // Nothing to choose until the key is saved.
  if (!data?.settings?.refract?.apiKey) return null;

  const chosen: TagList[] = (data.settings.refractLists?.lists ?? []).map(({ keyword, list }) => ({
    keyword,
    list,
  }));
  const saveAll = (lists: TagList[]) => save.mutate({ settings: { refractLists: { lists } } });

  return (
    <>
      <SubHeading
        title="Lists by tag"
        description="A title you add to Refract also goes in the list of each of its tags below."
      />
      {chosen.length > 0 && (
        <ul className="flex flex-wrap gap-2 md:col-span-2">
          {chosen.map((tag) => (
            <li
              key={tag.keyword}
              className="flex min-h-11 max-w-full items-center gap-2 rounded-lg border border-accent bg-accent/10 pr-1 pl-3 text-sm"
            >
              <span className="min-w-0 break-words">{tag.keyword}</span>
              <ArrowRight aria-label="goes in" className="size-4 shrink-0 text-text-muted" />
              <span className="min-w-0 font-medium break-words">{tag.list}</span>
              <button
                type="button"
                onClick={() => saveAll(chosen.filter((other) => other !== tag))}
                disabled={save.isPending}
                aria-label={`Remove ${tag.keyword}`}
                className="flex size-8 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-text/8 hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
              >
                <X aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddTag
        disabled={save.isPending}
        // A tag has one list: choosing again replaces it.
        onAdd={(tag) => saveAll([...chosen.filter((other) => other.keyword !== tag.keyword), tag])}
      />
      <p className="text-sm text-text-muted md:col-span-2">
        To sort what Refract has already, go to{" "}
        <Link to="/lists" className="font-medium text-accent hover:underline">
          Lists
        </Link>
        .
      </p>
      {save.error && (
        <p className="text-sm text-status-error md:col-span-2">{save.error.message}</p>
      )}
    </>
  );
}

function AddTag({ disabled, onAdd }: { disabled: boolean; onAdd: (tag: TagList) => void }) {
  const [keyword, setKeyword] = useState("");
  const [list, setList] = useState("");
  const { data } = useQuery(refractListOptionsQuery());

  const tag = keyword.trim().toLowerCase();
  // Without a name, the list is called like the tag: "Christmas".
  const defaultList = tag.slice(0, 1).toUpperCase() + tag.slice(1);

  function add() {
    if (!tag) return;
    onAdd({ keyword: tag, list: list.trim() || defaultList });
    setKeyword("");
    setList("");
  }

  // The page is one form already, which Enter would save instead.
  function addOnEnter(event: KeyboardEvent) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    add();
  }

  return (
    <div className="flex flex-col gap-3 md:col-span-2 md:flex-row md:items-end">
      <label className="flex flex-1 flex-col gap-1.5">
        <span className="text-sm font-medium">Tag</span>
        <input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onKeyDown={addOnEnter}
          list="refract-tags"
          placeholder="christmas"
          className={inputClass}
        />
        <datalist id="refract-tags">
          {data?.keywords.map((k) => (
            <option key={k.keyword} value={k.keyword}>
              {k.count === 1 ? "1 share" : `${k.count} shares`}
            </option>
          ))}
        </datalist>
      </label>
      <label className="flex flex-1 flex-col gap-1.5">
        <span className="text-sm font-medium">Refract list</span>
        <input
          value={list}
          onChange={(e) => setList(e.target.value)}
          onKeyDown={addOnEnter}
          list="refract-lists"
          placeholder={defaultList || "An existing one, or a new name"}
          maxLength={200}
          className={inputClass}
        />
        <datalist id="refract-lists">
          {data?.lists.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </label>
      <button
        type="button"
        onClick={add}
        disabled={disabled || !tag}
        className="h-10 rounded-md border border-border px-4 text-sm font-medium hover:bg-text/8 disabled:opacity-50"
      >
        Add
      </button>
    </div>
  );
}
