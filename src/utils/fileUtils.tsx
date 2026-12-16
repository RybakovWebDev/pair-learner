import { SupabaseClient, User } from "@supabase/supabase-js";

type ImportedPair = {
  word1: string;
  word2: string;
};

type ImportResult =
  | { success: true; successMessage: string; insertedPairs: Array<any> }
  | { success: false; error?: string };

export const MAX_FILE_SIZE = 1024 * 1024; // 1MB
export const MAX_PAIRS = 300;
const MAX_WORD_LENGTH = 35;

/** A cell as a word: its first comma-separated value, capitalized, then cut to the database's limit (capitalizing can
 * make a word longer: "ß" becomes "SS"). */
function cellToWord(cell: string) {
  const word = cell.split(",")[0].trim();
  return (word.charAt(0).toUpperCase() + word.slice(1)).slice(0, MAX_WORD_LENGTH);
}

function isUtf8(buffer: ArrayBuffer) {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    return true;
  } catch {
    return false;
  }
}

export async function handleFileImport(file: File, user: User, supabase: SupabaseClient): Promise<ImportResult> {
  if (!file) {
    return { success: false };
  }

  const fileExtension = file.name.split(".").pop()?.toLowerCase();

  if (!fileExtension || !["csv", "xlsx", "xls"].includes(fileExtension)) {
    return {
      success: false,
      error: "Please select a CSV or Excel file",
    };
  }

  if (file.size > MAX_FILE_SIZE) {
    return {
      success: false,
      error: "File is too large. Maximum size is 1MB.",
    };
  }

  try {
    const XLSX = await import("xlsx");

    const buffer = await file.arrayBuffer();
    // A CSV doesn't say how its letters are stored, and XLSX assumes an old Windows encoding, which garbles accents in
    // UTF-8 files (what most apps save today). 65001 is the code for UTF-8.
    const isUtf8Csv = fileExtension === "csv" && isUtf8(buffer);
    const workbook = XLSX.read(buffer, { type: "array", ...(isUtf8Csv && { codepage: 65001 }) });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];

    const rows = XLSX.utils.sheet_to_json(worksheet, {
      header: 1,
      raw: false,
      defval: "",
    }) as unknown[][];

    const hasExtraColumns = rows.some(
      (row) => row.filter((cell) => cell !== "" && cell !== null && cell !== undefined).length > 2
    );

    if (hasExtraColumns) {
      return {
        success: false,
        error: "File contains more than 2 columns. Please ensure your file has exactly two columns for word pairs.",
      };
    }

    const validPairs: ImportedPair[] = rows
      .filter(
        (row: unknown[]): row is [string, string, ...unknown[]] =>
          Array.isArray(row) &&
          row.length >= 2 &&
          typeof row[0] === "string" &&
          typeof row[1] === "string"
      )
      .map((row) => ({ word1: cellToWord(row[0]), word2: cellToWord(row[1]) }))
      .filter((pair) => pair.word1 !== "" && pair.word2 !== "")
      .slice(0, MAX_PAIRS);

    if (validPairs.length === 0) {
      return {
        success: false,
        error: "No valid word pairs found in file. Make sure each row has exactly two words.",
      };
    }

    const pairsToInsert = validPairs.map((pair) => ({
      ...pair,
      user_id: user.id,
      tag_ids: [],
    }));

    const { data: insertedPairs, error: insertError } = await supabase
      .from("word-pairs")
      .insert(pairsToInsert)
      .select();

    if (insertError) {
      console.error("Error inserting pairs:", insertError);
      return {
        success: false,
        error: "Failed to import pairs. Please try again.",
      };
    }

    return {
      success: true,
      successMessage: `Success! Imported ${validPairs.length} pairs.`,
      insertedPairs,
    };
  } catch (error) {
    console.error("Error processing file:", error);
    return {
      success: false,
      error: "Error reading file. Please make sure it's a valid file format.",
    };
  }
}
