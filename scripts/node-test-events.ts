interface TestEvent {
  type: string;
  data: {
    name?: string;
    nesting?: number;
    file?: string;
    line?: number;
    column?: number;
    skip?: string | boolean;
    todo?: string | boolean;
    count?: number;
    success?: boolean;
    counts?: Record<string, number>;
    details?: { type?: string };
  };
}

const recorded = new Set(["test:enqueue", "test:start", "test:pass", "test:fail", "test:plan", "test:summary", "test:interrupted"]);

export default async function* events(source: AsyncIterable<TestEvent>): AsyncGenerator<string> {
  for await (const { type, data } of source) {
    if (!recorded.has(type)) continue;
    const { name, nesting, file, line, column, skip, todo, count, success, counts } = data;
    yield JSON.stringify({ type, name, nesting, file, line, column, skip, todo, count, success, counts, kind: data.details?.type }) + "\n";
  }
}
