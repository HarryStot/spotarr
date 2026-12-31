import { Clapperboard } from "lucide-react";
import { type Form, SecretField, Section } from "./fields";
import { RefractLists } from "./refract-lists";

// Refract, the tracker of movies and TV shows: titles can go on its watchlist.
export function RefractSection({ form }: { form: Form }) {
  return (
    <Section
      id="refract"
      icon={<Clapperboard aria-hidden className="size-5" />}
      title="Refract"
      description="Send movies and TV shows to Refract's watchlist. Optional."
      info="Adds a Refract action to rules and buttons. Nothing is downloaded. A title Refract already has shows here as watched or in your list, and keeps its status there; the menu beside a title marks it as watched. To send everything on its own, add a rule in Automation."
    >
      <SecretField
        form={form}
        name="refract.apiKey"
        label="Personal key"
        placeholder="rfk_… with library and lists, read and write"
        wide
      />
      <RefractLists />
    </Section>
  );
}
