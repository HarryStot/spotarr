import { MessageCircle } from "lucide-react";
import { ConnectionState } from "./connection-state";
import { CopyField } from "./copy-field";
import { type Form, SecretField, Section, SubHeading, TextField } from "./fields";

// An Instagram account of Spotarr's own, to send reels to.
export function InstagramSection({ form }: { form: Form }) {
  return (
    <Section
      id="instagram"
      icon={<MessageCircle aria-hidden className="size-5" />}
      title="Instagram"
      description="Send reels by message to an account of Spotarr's own. Optional."
      info='A reel, a post, a picture or a title sent to that account is identified, and answered there with the titles found; answer "add" or "watched" to update Refract. Only your own messages are read. The README says how to set up the Meta app.'
      action={<ConnectionState name="Instagram" />}
    >
      <TextField
        form={form}
        name="instagram.sender"
        label="Your username"
        placeholder="the account you send from"
      />
      <SecretField form={form} name="instagram.token" label="Meta token" placeholder="EAA…" />
      <SecretField form={form} name="instagram.appSecret" label="Meta app secret" />
      <SubHeading
        title="Webhook"
        description="Copy these into the Meta app, where it asks for a callback URL."
      />
      <CopyField
        id="instagram-webhook-url"
        label="Callback URL"
        value={`${window.location.origin}/instagram/webhook`}
        secret={false}
        hint="Change it to the address Meta reaches Spotarr at, open to the internet."
      />
      <CopyField
        id="instagram-verify-token"
        label="Verify token"
        value={form.values["access.instagramVerifyToken"] ?? ""}
        hint="Only lets Meta check the address."
      />
    </Section>
  );
}
