import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// Every text the site translates, found in its code: t("…"), tr("…") and msg("…"), also over several lines. For the
// translation test (tests/unit/i18n.test.ts), never for the site itself. The demo's words are looked up by key
// (demo.country.france, see Welcome/Demo.tsx), so they aren't here.

const CALL = /\b(?:t|tr|msg)\(\s*("(?:[^"\\]|\\.)*")/g;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "i18n" ? [] : files(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Each text, with the files it's in. */
export function catalog(root = "src"): Map<string, string[]> {
  const texts = new Map<string, string[]>();
  for (const file of files(root)) {
    for (const match of readFileSync(file, "utf8").matchAll(CALL)) {
      const text = JSON.parse(match[1]) as string;
      texts.set(text, [...(texts.get(text) ?? []), file]);
    }
  }
  return texts;
}
