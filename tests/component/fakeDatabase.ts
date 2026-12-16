// An in-memory stand-in for the Supabase client, for tests that write. It keeps rows per table and behaves like the real
// project where it matters: a request returns at most 2,000 rows, and words over 35 characters, a second tag
// with the same name and the editor's temporary ids (not uuids) are refused, as are rows over `limitRows`.
// `failNext("tags", "insert")` makes the next such request fail; a third argument lets that many through first.
// `loseReply("tags", "insert")` carries the next such request out, but the answer never arrives.
type Row = Record<string, any>;
type Operation = "select" | "count" | "insert" | "update" | "delete";

const API_ROW_LIMIT = 2000;

export function createFakeDatabase() {
  const tables: Record<string, Row[]> = { "word-pairs": [], tags: [] };
  let failures: { table: string; operation: Operation; after: number }[] = [];
  let requests: { table: string; operation: Operation; rows: Row[]; ids: string[] }[] = [];
  let lost: { table: string; operation: Operation }[] = [];
  let rowLimits: Record<string, number> = {};
  let held: { table: string; operation: Operation; until: Promise<void> }[] = [];
  /** Set while answers to `select` are on their way: they hold what was there when the request was made. */
  let frozen: { table: string; until: Promise<void>; thaw: () => void } | null = null;
  let nextId = 1;

  function from(table: string) {
    let operation: Operation = "select";
    let values: Row[] | Row = [];
    let slice: [number, number] = [0, Infinity];
    let hasInvalidId = false;
    let ids: string[] = [];
    const filters: ((row: Row) => boolean)[] = [];
    const orders: { column: string; ascending: boolean }[] = [];

    const run = () => {
      const lostReply = lost.findIndex((l) => l.table === table && l.operation === operation);
      const answer = carryOut();
      if (lostReply === -1) return answer;
      lost.splice(lostReply, 1);
      return { data: null, count: null, error: { code: "", message: "TypeError: Failed to fetch" } };
    };

    const carryOut = () => {
      const failure = failures.findIndex((f) => f.table === table && f.operation === operation);
      requests.push({ table, operation, rows: operation === "insert" || operation === "update" ? [values].flat() : [], ids });
      if (failure !== -1 && failures[failure].after-- === 0) {
        failures.splice(failure, 1);
        return { data: null, count: null, error: { message: `${operation} failed` } };
      }

      if (hasInvalidId) return { data: null, count: null, error: { message: "invalid input syntax for type uuid" } };

      const matches = (row: Row) => filters.every((filter) => filter(row));

      if (operation === "insert") {
        const rows = (Array.isArray(values) ? values : [values]).map((value) => ({
          id: `db-${nextId++}`,
          created_at: new Date(Date.now() + nextId).toISOString(),
          ...value,
        })) as Row[];
        if (rows.some((row) => [row.word1, row.word2].some((word) => word?.length > 35))) {
          return { data: null, count: null, error: { code: "23514", message: 'violates check constraint "word1_length_check"' } };
        }
        if (rows.some((row) => tables[table].some((other) => other.id === row.id))) {
          const message = `duplicate key value violates unique constraint "${table}_pkey"`;
          return { data: null, count: null, error: { code: "23505", message } };
        }
        if (table === "tags" && rows.some((row) => tables.tags.some((t) => t.user_id === row.user_id && t.name === row.name))) {
          return { data: null, count: null, error: { message: "duplicate key value violates unique constraint" } };
        }
        if (tables[table].length + rows.length > (rowLimits[table] ?? Infinity)) {
          const message = `This account has reached its limit of ${rowLimits[table]} rows in ${table}`;
          return { data: null, count: null, error: { code: "23514", message } };
        }
        tables[table].push(...rows);
        return { data: rows.map((row) => ({ ...row })), count: null, error: null };
      }
      if (operation === "update") {
        tables[table] = tables[table].map((row) => (matches(row) ? { ...row, ...values } : row));
        return { data: null, count: null, error: null };
      }
      if (operation === "delete") {
        const gone = tables[table].filter(matches);
        tables[table] = tables[table].filter((row) => !matches(row));
        return { data: gone, count: null, error: null };
      }

      const found = tables[table].filter(matches);
      if (operation === "count") return { data: null, count: found.length, error: null };
      found.sort((a, b) => {
        for (const { column, ascending } of orders) {
          if (a[column] !== b[column]) return a[column] < b[column] === ascending ? -1 : 1;
        }
        return 0;
      });
      const rows = found.slice(slice[0], Math.min(slice[1], slice[0] + API_ROW_LIMIT));
      return { data: rows.map((row) => ({ ...row })), count: null, error: null };
    };

    const filter = (test: (row: Row) => boolean) => {
      filters.push(test);
      return query;
    };

    const query = {
      select: (_columns?: string, options?: { count?: string; head?: boolean }) => {
        if (options?.head) operation = "count";
        return query;
      },
      insert: (rows: Row | Row[]) => ((operation = "insert"), (values = rows), query),
      update: (fields: Row) => ((operation = "update"), (values = fields), query),
      delete: () => ((operation = "delete"), query),
      eq: (column: string, value: unknown) => {
        if (column === "id" && String(value).startsWith("temp-")) hasInvalidId = true;
        return filter((row) => row[column] === value);
      },
      neq: (column: string, value: unknown) =>
        filter((row) => (value === "{}" ? row[column].length > 0 : row[column] !== value)),
      in: (column: string, list: string[]) => {
        if (column === "id") ids = list;
        return filter((row) => list.includes(row[column]));
      },
      contains: (column: string, list: unknown[]) => filter((row) => list.every((item) => row[column]?.includes(item))),
      ilike: (column: string, pattern: string) =>
        filter((row) => row[column].toLowerCase().includes(pattern.replaceAll("%", "").toLowerCase())),
      // Only the editor's filters: "Load more" (`created_at.lt."…",…`) and search (`word1.ilike."%cat%",…`).
      or: (expression: string) => {
        const before = expression.match(/^created_at\.lt\."(.*?)"/)?.[1];
        if (before !== undefined) return filter((row) => row.created_at < before);
        const text = expression.match(/"%(.*?)%"/)?.[1].toLowerCase();
        if (text === undefined) throw new Error(`The fake database doesn't support or(${expression})`);
        return filter((row) => [row.word1, row.word2].some((word) => word.toLowerCase().includes(text)));
      },
      order: (column: string, { ascending = true } = {}) => (orders.push({ column, ascending }), query),
      range: (first: number, last: number) => ((slice = [first, last + 1]), query),
      limit: (count: number) => ((slice = [0, count]), query),
      then: (resolve: (result: any) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(held.find((h) => h.table === table && h.operation === operation)?.until)
          .then(run)
          .then(async (answer) => {
            if (operation === "select" && frozen?.table === table) await frozen.until;
            return answer;
          })
          .then(resolve, reject),
    };
    return query;
  }

  return {
    client: { from },
    rows: (table: "word-pairs" | "tags") => tables[table],
    requests: (operation: Operation) => requests.filter((request) => request.operation === operation),
    failNext: (table: "word-pairs" | "tags", operation: Operation, after = 0) =>
      void failures.push({ table, operation, after }),
    loseReply: (table: "word-pairs" | "tags", operation: Operation) => void lost.push({ table, operation }),
    /** Makes such requests wait until the returned function is called. */
    hold: (table: "word-pairs" | "tags", operation: Operation) => {
      let release = () => {};
      const hold = { table, operation, until: new Promise<void>((resolve) => (release = resolve)) };
      held.push(hold);
      return () => {
        held = held.filter((h) => h !== hold);
        release();
      };
    },
    /** From now on, answers to `select` hold what's there now but arrive only after `thaw`. */
    freeze: (table: "word-pairs" | "tags") => {
      let thaw = () => {};
      frozen = { table, until: new Promise<void>((resolve) => (thaw = resolve)), thaw };
    },
    thaw: () => {
      frozen?.thaw();
      frozen = null;
    },
    limitRows: (table: "word-pairs" | "tags", limit: number) => void (rowLimits[table] = limit),
    reset: (pairs: Row[] = [], tags: Row[] = []) => {
      tables["word-pairs"] = pairs;
      tables.tags = tags;
      failures = [];
      lost = [];
      requests = [];
      rowLimits = {};
      held = [];
      frozen = null;
    },
  };
}
