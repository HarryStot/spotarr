import { MessageCircle } from "lucide-react";
import { ConnectionState } from "./connection-state";
import { type Form, SecretField, Section, TextField } from "./fields";

// An Instagram account of Spotarr's own, to send reels to.
export function InstagramSection({ form }: { form: Form }) {
  return (
    <Section
      id="instagram"
      icon={<MessageCircle aria-hidden className="size-5" />}
      title="Instagram"
      description="Send reels by message to an account of Spotarr's own. Optional."
      info="Read every minute: a reel, a post, a picture or a title sent to that account is identified. Only your own messages are read. The README says how to get the token."
      action={<ConnectionState name="Instagram" />}
    >
      <TextField
        form={form}
        name="instagram.sender"
        label="Your username"
        placeholder="the account you send from"
      />
      <SecretField form={form} name="instagram.token" label="Meta token" placeholder="EAA…" />
    </Section>
  );
}
