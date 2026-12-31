import { QuotaError, SpotarrError } from "../../errors";
import { log } from "../../log";
import type { RuleRepository } from "../auto-add/repository";
import { endIdentification } from "../identification/use-cases/end-identification";
import { startIdentification } from "../identification/use-cases/start-identification";
import type { InstagramInbox } from "../instagram/repository";
import { replyOnInstagram } from "../instagram/use-cases/reply-on-instagram";
import type { SettingsRepository } from "../settings/repository";
import type { ShareRepository } from "./repository";
import type { IdentificationResult, RetryRequest, ShareInput } from "./types";

// `retry` is what a Retry asked for: an effort, a hint. Empty for a new Share.
export type Identify = (
  shareId: string,
  input: ShareInput,
  retry: RetryRequest,
) => Promise<IdentificationResult>;

// Runs Identifications in the background. The queue itself is the shares
// table: a Share is waiting while its status is QUEUED, so nothing is lost on a
// restart. `concurrency` workers each loop: take the next QUEUED Share,
// identify it, start over; with nothing waiting, look again a second later.
//
// A Share's whole lifecycle happens here: claimed, identified, finished or
// failed, then ended (auto add, and the reply on Instagram). When the LLM's
// limit is reached, everything waits for its end (see ShareRepository.pause).
// When it takes too long, that Share alone is tried again later (see
// ShareRepository.retryLater).
export class ShareQueue {
  private readonly shares: ShareRepository;
  private readonly settings: SettingsRepository;
  private readonly rules: RuleRepository;
  private readonly inbox: InstagramInbox;
  private readonly identify: Identify;
  private readonly idleMs: number;

  constructor(deps: {
    shares: ShareRepository;
    settings: SettingsRepository;
    // Auto add's Rules, read when an Identification ends.
    rules: RuleRepository;
    // The Instagram messages to answer when an Identification ends.
    inbox: InstagramInbox;
    // The Identification itself. Tests replace it, so no LLM is called.
    identify?: Identify;
    // How long a worker waits when nothing is queued. Tests shorten it.
    idleMs?: number;
  }) {
    this.shares = deps.shares;
    this.settings = deps.settings;
    this.rules = deps.rules;
    this.inbox = deps.inbox;
    this.identify =
      deps.identify ??
      ((shareId, input, retry) => startIdentification(shareId, input, retry, deps.settings));
    this.idleMs = deps.idleMs ?? 1000;
  }

  // Puts the Identifications a restart interrupted back in line, then starts
  // the workers. The concurrency setting applies at the next start.
  async start(): Promise<void> {
    await this.shares.requeueInterrupted();
    const { concurrency } = (await this.settings.get()).extraction;
    for (let i = 0; i < concurrency; i++) void this.work();
  }

  // One worker. Never stops: a database error only means trying again later.
  private async work(): Promise<void> {
    while (true) {
      const id = await this.shares.claimNext().catch((error) => {
        log({ step: "queue", error: String(error) });
        return undefined;
      });
      if (id) await this.process(id);
      else await Bun.sleep(this.idleMs);
    }
  }

  private async process(id: string): Promise<void> {
    const started = performance.now();
    const elapsed = () => Math.round(performance.now() - started);
    try {
      const input = await this.shares.input(id);
      const result = await this.identify(id, input, await this.shares.retryRequest(id));
      await this.shares.finish(id, result, elapsed());
      if (result.method === "LLM") await this.shares.resume();
      log({ shareId: id, step: "identification", durationMs: elapsed(), status: result.status });
    } catch (error) {
      // The LLM's limit, or its overload, is no fault of this Share: it waits for its turn.
      if (error instanceof QuotaError) {
        log({ shareId: id, step: "quota", error: error.message, retryAt: error.retryAt });
        await this.shares.pause(id, error);
        return;
      }
      const tookTooLong = error instanceof SpotarrError && error.code === "timeout";
      if (tookTooLong && (await this.shares.retryLater(id))) {
        log({ shareId: id, step: "timeout", durationMs: elapsed(), error: error.message });
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      log({ shareId: id, step: "identification", durationMs: elapsed(), error: message });
      await this.shares.fail(id, message, elapsed());
    }
    // Outside the try: what follows never changes the Share's outcome.
    const deps = {
      shares: this.shares,
      settings: this.settings,
      rules: this.rules,
    };
    await endIdentification(id, deps).catch((error) =>
      log({ shareId: id, step: "ended", error: String(error) }),
    );
    // After auto add, so the reply says what it did.
    await replyOnInstagram(id, { ...deps, inbox: this.inbox });
  }
}
