// A minimal stand-in for a supabase-js query: `eq` and `order` are accepted and ignored, `range` slices the rows, and
// awaiting it resolves to `{ data, error }` like the real builder (an error if it `fails`).
type Result = { data: unknown[] | null; error: { message: string } | null };

export function mockQuery(rows: unknown[], fails = false) {
  let data = rows;
  const query = {
    eq: () => query,
    order: () => query,
    range: (from: number, to: number) => {
      data = rows.slice(from, to + 1);
      return query;
    },
    then: <T>(resolve: (result: Result) => T, reject?: (reason: unknown) => T) =>
      Promise.resolve<Result>(fails ? { data: null, error: { message: "failed" } } : { data, error: null }).then(resolve, reject),
  };
  return query;
}
