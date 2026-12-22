import type { Pair } from "@/constants";
import { isAccountFull } from "@/data/limits";
import { tr } from "@/i18n/I18n";
import type { Library } from "@/data/library";

type ImportedPair = Pick<Pair, "word1" | "word2">;

type ImportResult =
  | {
      success: true;
      successMessage: string;
      /** Whether the message says more than how many pairs were imported, so it's worth reading. */
      hasNotes: boolean;
      insertedPairs: Pair[];
    }
  // `insertedPairs`: what was saved before an import broke off.
  | { success: false; error?: string; insertedPairs?: Pair[] };

export const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB
export const MAX_PAIRS = 5000;
/** The most pairs importing can bring a library to. (The database's own limit is 25,000.) */
export const MAX_LIBRARY = 20_000;
export const MAX_WORD_LENGTH = 35;
/** Pairs saved per request: the API returns at most 2,000 rows, and smaller groups show progress. */
const INSERT_BATCH_SIZE = 500;

export const libraryFull = () => tr("Your library is full. Importing can fill it up to {count} pairs.", { count: MAX_LIBRARY });

/** A number as the messages show it: "5,000". */
export function grouped(count: number) {
  return count.toLocaleString("en-US");
}

/** A cell as a word: its first comma-separated value, capitalized, then cut to the database's limit (capitalizing can
 * make a word longer: "ß" becomes "SS"). Characters the database refuses go too: control characters, such as a zero
 * byte, become spaces, and half an emoji left by the cut is dropped. */
function cellToWord(cell: string) {
  const word = cell.split(",")[0].replace(/\p{Cc}/gu, " ").trim();
  const capitalized = word.charAt(0).toUpperCase() + word.slice(1);
  const cut = capitalized.slice(0, MAX_WORD_LENGTH).replace(/[\uD800-\uDBFF]$/, "").trim();
  return { word: cut, shortened: cell.includes(",") || cut !== capitalized };
}

function isUtf8(buffer: ArrayBuffer) {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    return true;
  } catch {
    return false;
  }
}

async function readRows(file: File, fileExtension: string) {
  const XLSX = await import("xlsx");

  const buffer = await file.arrayBuffer();
  // A CSV doesn't say how its letters are stored, and XLSX assumes an old Windows encoding, which garbles accents in
  // UTF-8 files (what most apps save today). 65001 is the code for UTF-8.
  const isUtf8Csv = fileExtension === "csv" && isUtf8(buffer);
  const workbook = XLSX.read(buffer, { type: "array", ...(isUtf8Csv && { codepage: 65001 }) });
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];

  return XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    raw: false,
    defval: "",
  }) as unknown[][];
}

/** What makes two pairs the same: both words, whatever their capitals (an import gives every word one). */
export const identity = (pair: ImportedPair) => JSON.stringify([pair.word1.toLowerCase(), pair.word2.toLowerCase()]);

/** Picks the pairs to save from a file's rows, and counts what was left out and why. */
function pickPairs(rows: unknown[][], library: Pair[]) {
  const known = new Set(library.map(identity));
  const room = Math.max(0, MAX_LIBRARY - library.length);
  const limit = Math.min(MAX_PAIRS, room);
  const picked = { pairs: [] as ImportedPair[], duplicates: 0, incomplete: 0, shortened: 0, didNotFit: 0 };

  for (const row of rows) {
    const [first, second] = [row[0], row[1]].map((cell) => cellToWord(typeof cell === "string" ? cell : ""));
    const pair = { word1: first.word, word2: second.word };
    if (!pair.word1 || !pair.word2) {
      if (row.some((cell) => String(cell ?? "").trim())) picked.incomplete++; // blank rows don't count
      continue;
    }
    // Before the limit, so importing a long file again goes on where the first time stopped.
    if (known.has(identity(pair))) {
      picked.duplicates++;
      continue;
    }
    known.add(identity(pair));
    if (picked.pairs.length === limit) {
      picked.didNotFit++;
      continue;
    }
    picked.shortened += Number(first.shortened) + Number(second.shortened);
    picked.pairs.push(pair);
  }
  return { ...picked, fillsLibrary: room <= MAX_PAIRS };
}

export type Picked = ReturnType<typeof pickPairs>;

/** What was left out of an import and why, a sentence each. */
export function notesOf({ pairs, duplicates, incomplete, shortened, didNotFit, fillsLibrary }: Picked) {
  const notes: string[] = [];
  if (duplicates && pairs.length) notes.push(tr("Duplicates skipped: {count}.", { count: duplicates }));
  if (incomplete) notes.push(tr("Incomplete rows skipped: {count}.", { count: incomplete }));
  if (didNotFit) {
    notes.push(
      fillsLibrary
        ? tr("{count} more didn't fit: importing can fill your library up to {total} pairs.", { count: didNotFit, total: MAX_LIBRARY })
        : tr("{count} more didn't fit in one import. Import the file again to add them.", { count: didNotFit }),
    );
  }
  if (shortened) notes.push(tr("Words shortened: {count}.", { count: shortened }));
  return notes;
}

const nothingNew = () => tr("Nothing new to import: you already have all the pairs in this file.");

function report(picked: Picked) {
  const notes = notesOf(picked);
  const summary = picked.pairs.length ? tr("Success! Imported {count} pairs.", { count: picked.pairs.length }) : nothingNew();
  return { successMessage: [summary, ...notes].join(" "), hasNotes: notes.length > 0 };
}

/** `created_at` for each of `count` pairs, a microsecond apart with the first the newest, so that the list (newest first)
 * shows them in the file's order. All are later than the pairs already there, even if this computer's clock is behind. */
export function creationTimes(count: number, library: Pair[]) {
  const newest = library.reduce((latest, pair) => Math.max(latest, Date.parse(pair.created_at ?? "") || 0), 0);
  const firstMs = Math.max(Date.now(), newest + 2 + Math.ceil(count / 1000));
  return Array.from({ length: count }, (_, i) => {
    const microseconds = firstMs * 1000 - i;
    const milliseconds = new Date(Math.floor(microseconds / 1000)).toISOString().slice(0, -1);
    return `${milliseconds}${String(microseconds % 1000).padStart(3, "0")}Z`;
  });
}

/** A list that was read and checked against the library, before anything is saved: the pairs to add, and what's left out. */
export type ImportPlan = { ok: true; picked: Picked; existing: Pair[] } | { ok: false; error?: string };

/** Reads a CSV or Excel file and picks the pairs an import would add to the library as it is now. Nothing is saved. */
export async function planImport(file: File, library: Pick<Library, "fetchAllPairs">): Promise<ImportPlan> {
  if (!file) {
    return { ok: false };
  }

  const fileExtension = file.name.split(".").pop()?.toLowerCase();

  if (!fileExtension || !["csv", "xlsx", "xls"].includes(fileExtension)) {
    return {
      ok: false,
      error: tr("Please select a CSV or Excel file"),
    };
  }

  if (file.size > MAX_FILE_SIZE) {
    return {
      ok: false,
      error: tr("File is too large. Maximum size is 2 MB."),
    };
  }

  let rows: unknown[][];
  try {
    rows = await readRows(file, fileExtension);
  } catch (error) {
    console.error("Error processing file:", error);
    return {
      ok: false,
      error: tr("Error reading file. Please make sure it's a valid file format."),
    };
  }

  const hasExtraColumns = rows.some(
    (row) => row.filter((cell) => cell !== "" && cell !== null && cell !== undefined).length > 2,
  );

  if (hasExtraColumns) {
    return {
      ok: false,
      error: tr("File contains more than 2 columns. Please ensure your file has exactly two columns for word pairs."),
    };
  }

  const { data: existing, error: libraryError } = await library.fetchAllPairs();
  if (libraryError) {
    console.error("Error importing pairs:", libraryError);
    return { ok: false, error: tr("Failed to import pairs. Please try again.") };
  }

  const picked = pickPairs(rows, existing);
  if (picked.pairs.length === 0 && picked.didNotFit > 0) {
    return { ok: false, error: libraryFull() };
  }
  if (picked.pairs.length === 0 && picked.duplicates === 0) {
    return {
      ok: false,
      error: tr("No valid word pairs found in file. Make sure each row has a word and its translation."),
    };
  }
  return { ok: true, picked, existing };
}

/** A pasted list as the file it would be: two columns separated by a tab, a comma or a semicolon, one pair per line. */
export const pastedFile = (text: string) => new File([text], "paste.csv", { type: "text/csv" });

/** Saves what `planImport` picked. `onProgress` is told how many are saved, before each request. */
async function savePicked(
  picked: Picked,
  existing: Pair[],
  library: Library,
  onProgress?: (saved: number, total: number) => void,
): Promise<ImportResult> {
  const insertedPairs: Pair[] = [];
  const { pairs } = picked;
  const total = pairs.length;
  try {
    const times = creationTimes(total, existing);
    const pairsToInsert = pairs.map((pair, i) => ({ ...pair, user_id: library.userId, tag_ids: [], created_at: times[i] }));

    for (let from = 0; from < total; from += INSERT_BATCH_SIZE) {
      onProgress?.(from, total);
      const { data, error } = await library.insertPairs(pairsToInsert.slice(from, from + INSERT_BATCH_SIZE));
      if (error) throw error;
      insertedPairs.push(...data);
    }

    return { success: true, ...report(picked), insertedPairs };
  } catch (error) {
    console.error("Error importing pairs:", error);
    if (isAccountFull(error as Parameters<typeof isAccountFull>[0])) {
      return { success: false, error: libraryFull(), ...(insertedPairs.length && { insertedPairs }) };
    }
    if (insertedPairs.length === 0) {
      return { success: false, error: tr("Failed to import pairs. Please try again.") };
    }
    return {
      success: false,
      error: tr("Only {count} of {total} pairs were imported. Import the file again to add the rest.", { count: insertedPairs.length, total }),
      insertedPairs,
    };
  }
}

/** Saves a list that was shown first. The library may have changed since it was read (another tab, another device), so
 * it's read again: pairs that are there by now are skipped, and it's never filled beyond its limit. */
export async function saveImport(
  picked: Picked,
  library: Library,
  onProgress?: (saved: number, total: number) => void,
): Promise<ImportResult> {
  const { data: existing, error } = await library.fetchAllPairs();
  if (error) {
    console.error("Error importing pairs:", error);
    return { success: false, error: tr("Failed to import pairs. Please try again.") };
  }
  const known = new Set(existing.map(identity));
  const fresh = picked.pairs.filter((pair) => !known.has(identity(pair)));
  const room = Math.max(0, MAX_LIBRARY - existing.length);
  if (fresh.length > 0 && room === 0) return { success: false, error: libraryFull() };
  const pairs = fresh.slice(0, room);
  const now: Picked = {
    ...picked,
    pairs,
    duplicates: picked.duplicates + (picked.pairs.length - fresh.length),
    didNotFit: picked.didNotFit + (fresh.length - pairs.length),
    fillsLibrary: picked.fillsLibrary || fresh.length > pairs.length,
  };
  return savePicked(now, existing, library, onProgress);
}

/** Imports the word pairs of a CSV or Excel file in one go. `onProgress` is told how many are saved, before each request. */
export async function handleFileImport(
  file: File,
  library: Library,
  onProgress?: (saved: number, total: number) => void,
): Promise<ImportResult> {
  const plan = await planImport(file, library);
  if (!plan.ok) return { success: false, ...(plan.error && { error: plan.error }) };
  return savePicked(plan.picked, plan.existing, library, onProgress);
}
