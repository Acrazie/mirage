import { fakeReader } from "../mirage/skills/mirage-mode/scripts/watch-pr/fakes.test-helper.ts";
import { runQueued } from "../mirage/skills/mirage-mode/scripts/watch-pr/policy.ts";
import { parsePrNumber, type NonEmpty, type PrContext } from "../mirage/skills/mirage-mode/scripts/watch-pr/types.ts";

const outcomes = ["OPEN", "CLOSED", "MERGED"] as const;
type Outcome = (typeof outcomes)[number];
const timestamp = "2026-01-01T00:00:00Z";
class NextRead {
  constructor(readonly number: number) {}
}
let completed = 0;
let otherTerminal = 0;
let bounded = 0;

async function explore(contexts: NonEmpty<PrContext>, sweepInterval: number, inputs: Outcome[]) {
  const reader = fakeReader();
  const merged = new Set<number>();
  const trace: string[] = [];
  let now = 0;
  try {
    const verdict = await runQueued({
      contexts,
      options: { interval: 10, sweepInterval, timeout: 0, allowDraft: false, maxQueryErrors: 3 },
      dependencies: {
        clock: {
          now: () => now,
          observedAt: () => timestamp,
          async sleep(seconds) { now += seconds; },
        },
        emit() {},
        reader: {
          ...reader,
          async pullRequest(context) {
            const state = inputs[trace.length];
            if (state === undefined) throw new NextRead(context.number);
            trace.push(`t=${now} #${context.number} ${state}`);
            if (state === "MERGED") merged.add(context.number);
            return {
              ...await reader.pullRequest(context),
              state,
              mergedAt: state === "MERGED" ? timestamp : null,
            };
          },
        },
      },
    });
    if (verdict.kind === "COMPLETE") {
      const expected = contexts.map(pr => pr.number);
      const reported = verdict.merged.map(pr => pr.context.number);
      if (expected.some(number => !merged.has(number)) || reported.join() !== expected.join())
        throw new Error(`COMPLETE reported [${reported}] for queue [${expected}] with observed merges [${[...merged]}]`);
      completed++;
    } else {
      otherTerminal++;
    }
  } catch (error) {
    if (!(error instanceof NextRead))
      throw new Error(`queue size ${contexts.length}, sweep ${sweepInterval}s: ${trace.join(" → ")}`, { cause: error });
    if (inputs.length === 6) {
      bounded++;
      return;
    }
    for (const outcome of merged.has(error.number) ? ["MERGED"] as const : outcomes)
      await explore(contexts, sweepInterval, [...inputs, outcome]);
  }
}

for (const sweep of [10, 30]) {
  const contexts: [PrContext, ...PrContext[]] = [{ owner: "owner", repo: "repo", number: parsePrNumber(1) }];
  for (let size = 1; size <= 3; size++) {
    await explore(contexts, sweep, []);
    contexts.push({ ...contexts[0], number: parsePrNumber(size + 1) });
  }
}
if (!completed) throw new Error("No COMPLETE verdict exercised");
console.log({ completed, otherTerminal, bounded });
