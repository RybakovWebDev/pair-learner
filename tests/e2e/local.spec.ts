import { expect, test, type Page } from "@playwright/test";
import * as XLSX from "xlsx";

import { cleanupE2EData, credentials, E2E_PREFIX, expectBoardReady, importList as importThroughSheet, testAccountClient } from "./helpers";

// Using the site without an account ("Local only"): the library lives in this browser (IndexedDB). Then the library file
// (Export library / Import library), and what signing in does with the browser's words. The roadmap's acceptance test is
// "restores everything, and a second import adds nothing", here through the browser and through the account.

const words = (n: number) => Array.from({ length: n }, (_, i) => [`${E2E_PREFIX}w${i}`, `${E2E_PREFIX}v${i}`]);

async function startLocal(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Start without an account" }).first().click();
  await expect(page.getByRole("alertdialog", { name: "Saved in this browser only" })).toBeVisible();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  // The first time, the tour (tests of its own below); skipping it leads to Learn.
  await page.getByRole("dialog").getByRole("button", { name: "Skip tour" }).click();
  await expect(page).toHaveURL(/\/learn$/);
}

async function importList(page: Page, rows: string[][]) {
  await page.goto("/edit");
  await importThroughSheet(page, {
    name: "words.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(rows.map((row) => row.join(",")).join("\n")),
  });
  await expect(page.getByText(/Success! Imported/)).toBeVisible();
}

/** A library file, as Export library writes it. */
function libraryFile(pairs: { word1: string; word2: string; tags: string[] }[], tags: string[]) {
  const book = XLSX.utils.book_new();
  const width = Math.max(1, ...pairs.map((p) => p.tags.length));
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.aoa_to_sheet([
      ["Word 1", "Word 2", ...Array.from({ length: width }, (_, i) => `Tag ${i + 1}`)],
      ...pairs.map((p) => [p.word1, p.word2, ...p.tags]),
    ]),
    "Pairs",
  );
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Tag"], ...tags.map((t) => [t])]), "Tags");
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.aoa_to_sheet([
      ["Format", "Pair Learner library"],
      ["Version", "1"],
    ]),
    "Pair Learner",
  );
  return Buffer.from(XLSX.write(book, { type: "buffer", bookType: "xlsx" }));
}

function readLibrary(bytes: Buffer) {
  const book = XLSX.read(bytes, { type: "buffer", raw: true });
  const rows = (name: string) => XLSX.utils.sheet_to_json<string[]>(book.Sheets[name], { header: 1, raw: true, defval: "" });
  return {
    pairs: rows("Pairs")
      .slice(1)
      .map(([word1, word2, ...tags]) => ({ word1: String(word1), word2: String(word2), tags: tags.filter(Boolean).map(String) })),
    tags: rows("Tags")
      .slice(1)
      .map(([name]) => String(name)),
  };
}

/** The Account page once it can be used: until React knows whose it is, parts of it are inert. */
async function openAccount(page: Page) {
  await page.goto("/account");
  await expect(page.locator("main [inert]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Export library" })).toBeVisible();
}

async function exportLibrary(page: Page) {
  await openAccount(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export library" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^pair-learner-library-\d{4}-\d\d-\d\d\.xlsx$/);
  const chunks: Buffer[] = [];
  for await (const chunk of (await file.createReadStream())!) chunks.push(chunk as Buffer);
  return readLibrary(Buffer.concat(chunks));
}

async function importLibrary(page: Page, buffer: Buffer) {
  await openAccount(page);
  await page.getByLabel("Import library").setInputFiles({ name: "library.xlsx", mimeType: "application/octet-stream", buffer });
}

const LIBRARY = {
  pairs: [
    { word1: `${E2E_PREFIX}007`, word2: "=SUM(A1:A2)", tags: [`${E2E_PREFIX}Numbers, misc`, `${E2E_PREFIX}Quote "q"`] },
    { word1: `${E2E_PREFIX}猫`, word2: "кіт", tags: [`${E2E_PREFIX}Numbers, misc`] },
    { word1: `${E2E_PREFIX}TRUE`, word2: "  spaced  ", tags: [] },
  ],
  tags: [`${E2E_PREFIX}Numbers, misc`, `${E2E_PREFIX}Quote "q"`, `${E2E_PREFIX}Unused`],
};

test.describe("without an account", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("words are kept in this browser, survive a reload and can be played", async ({ page }) => {
    await startLocal(page);
    await expect(page.getByRole("navigation", { name: "Pages" })).toBeVisible();
    await importList(page, words(6));
    await page.reload();
    // The list is newest first, and an import puts the file's first row on top (capitalised, as imports do).
    await expect.poll(() => page.locator("main input").evaluateAll((all) => all.map((el) => (el as HTMLInputElement).value))).toContain("E2e-w0");
    await expect(page.getByText("Saved in this browser only.")).toBeVisible();

    await page.goto("/learn");
    await expectBoardReady(page);

    // Before React runs, the pages are drawn for "Local only": the tab bar, not the way in.
    await page.route(/_next\/static\/.*\.js/, (route) => route.abort());
    await page.goto("/learn");
    await expect(page.locator("html")).toHaveAttribute("data-local", "");
    await expect(page.getByRole("navigation", { name: "Pages" })).toBeVisible();
  });

  // Nothing to export from an empty library: the button is off, and on again once there's a pair or a tag (2026-12-19).
  test("Export library is off while the library is empty", async ({ page }) => {
    await startLocal(page);
    await openAccount(page);
    await expect(page.getByRole("button", { name: "Export library" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Import library" })).toBeEnabled();
    await importLibrary(page, libraryFile([], [`${E2E_PREFIX}Only a tag`]));
    await page.getByRole("alertdialog").getByRole("button", { name: "Add to my library" }).click();
    await expect(page.getByRole("button", { name: "Export library" })).toBeEnabled();
    await page.getByRole("button", { name: "Delete all tags" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete all" }).click();
    await expect(page.getByRole("button", { name: "Export library" })).toBeDisabled();
  });

  test("a library file brings back everything exactly, and importing it twice adds nothing", async ({ page }) => {
    await startLocal(page);
    await importLibrary(page, libraryFile(LIBRARY.pairs, LIBRARY.tags));
    const dialog = page.getByRole("alertdialog", { name: "Import library?" });
    await expect(dialog).toContainText("New word pairs3");
    await expect(dialog).toContainText("New tags3");
    await dialog.getByRole("button", { name: "Add to my library" }).click();
    await expect(page.getByText("Imported: 3 word pairs.")).toBeVisible();

    const exported = await exportLibrary(page);
    expect(exported).toEqual({ pairs: LIBRARY.pairs, tags: LIBRARY.tags });

    // Into an empty library: everything back as it was.
    await page.getByRole("button", { name: "Delete all word pairs" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete all" }).click();
    await page.getByRole("button", { name: "Delete all tags" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete all" }).click();
    await expect(page.getByText("All tags have been deleted.")).toBeVisible();
    await importLibrary(page, libraryFile(exported.pairs, exported.tags));
    await page.getByRole("alertdialog").getByRole("button", { name: "Add to my library" }).click();
    await expect(page.getByText("Imported: 3 word pairs.")).toBeVisible();
    expect(await exportLibrary(page)).toEqual(exported);

    // The same file again: nothing to do, so nothing is asked (Replace would only delete it all and write it back).
    await importLibrary(page, libraryFile(exported.pairs, exported.tags));
    await expect(page.getByText("Nothing new to import: you already have all the pairs in this file.")).toBeVisible();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);

    // A library file in the ordinary import is sent to the right place.
    await page.goto("/edit");
    await importThroughSheet(page, {
      name: "library.xlsx",
      mimeType: "application/octet-stream",
      buffer: libraryFile(exported.pairs, exported.tags),
    });
    await expect(page.getByText(/This is a library file/)).toBeVisible();
  });

  // Restoring an older backup to be rid of the words added since: the file adds nothing, but Replace is what's wanted. It
  // wasn't offered at all before (2026-12-19).
  test("a file that adds nothing can still replace the library", async ({ page }) => {
    await startLocal(page);
    await importLibrary(page, libraryFile(LIBRARY.pairs, LIBRARY.tags));
    await page.getByRole("alertdialog").getByRole("button", { name: "Add to my library" }).click();
    await expect(page.getByText("Imported: 3 word pairs.")).toBeVisible();
    await importList(page, words(2));

    await importLibrary(page, libraryFile(LIBRARY.pairs, LIBRARY.tags));
    const dialog = page.getByRole("alertdialog", { name: "Import library?" });
    await expect(dialog).toContainText("Nothing new to import: you already have all the pairs in this file.");
    await expect(dialog).toContainText("New word pairs0");
    await expect(dialog.getByRole("button", { name: "Add to my library" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Replace my library" }).click();
    await expect(page.getByRole("alertdialog", { name: "Replace your library?" })).toContainText("5 word pairs and 3 tags");
    await page.getByRole("alertdialog").getByRole("button", { name: "Replace", exact: true }).click();
    await expect(page.getByText("Imported: 3 word pairs.")).toBeVisible();
    expect(await exportLibrary(page)).toEqual({ pairs: LIBRARY.pairs, tags: LIBRARY.tags });
  });

  test("replacing the library asks once more, then holds just the file", async ({ page }) => {
    await startLocal(page);
    await importList(page, words(2));
    await importLibrary(page, libraryFile(LIBRARY.pairs, LIBRARY.tags));
    await page.getByRole("alertdialog").getByRole("button", { name: "Replace my library" }).click();
    await expect(page.getByRole("alertdialog", { name: "Replace your library?" })).toContainText("2 word pairs and 0 tags");
    await page.getByRole("alertdialog").getByRole("button", { name: "Replace", exact: true }).click();
    await expect(page.getByText("Imported: 3 word pairs.")).toBeVisible();
    expect(await exportLibrary(page)).toEqual({ pairs: LIBRARY.pairs, tags: LIBRARY.tags });
  });
});

test.describe("signing in with words in this browser", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.afterEach(async () => {
    const { supabase } = await testAccountClient();
    await cleanupE2EData(supabase);
  });

  async function signIn(page: Page) {
    const { email, password } = credentials();
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("textbox", { name: "Email" }).fill(email);
    await page.getByRole("textbox", { name: "Password" }).fill(password);
    await page.getByRole("dialog").getByRole("button", { name: "Sign in", exact: true }).click();
  }

  test("asks, and can stay out, use the account's words, or combine them without duplicates", async ({ page }) => {
    const { supabase } = await testAccountClient();
    const countAccount = async () =>
      (await supabase.from("word-pairs").select("word1", { count: "exact", head: true }).ilike("word1", `${E2E_PREFIX}%`)).count;

    await startLocal(page);
    await importList(page, words(3));

    // Stay signed out: nothing changes, the browser keeps its words.
    await page.goto("/learn");
    await signIn(page);
    const question = page.getByRole("alertdialog", { name: "You have words in two places" });
    await expect(question).toContainText("In this browser3 word pairs");
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toBeHidden();
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    expect(await countAccount()).toBe(0);

    // Combine: the browser's words go into the account, and the browser is emptied.
    await signIn(page);
    await question.getByRole("button", { name: "Combine them" }).click();
    await expect(question).toBeHidden();
    await expect.poll(countAccount).toBe(3);
    await expectBoardReady(page);
    expect(await page.evaluate(() => document.documentElement.hasAttribute("data-local"))).toBe(false);
  });

  test.describe("an account deleted on another device before the question was answered", () => {
    const gone = { status: 403, json: { code: 403, error_code: "user_not_found", msg: "User from sub claim in JWT does not exist" } };

    /** Signed in with the question open, and then the account is gone. What is written to it from then on is kept. */
    async function deletedMeanwhile(page: Page) {
      await startLocal(page);
      await importList(page, words(3));
      await page.goto("/learn");
      await signIn(page);
      const question = page.getByRole("alertdialog", { name: "You have words in two places" });
      await expect(question).toBeVisible();
      await expect(question.getByRole("button", { name: "Combine them" })).toBeEnabled();

      // Its login still opens the tables for up to an hour: they're empty, and would take new words.
      const written: string[] = [];
      await page.route("**/auth/v1/logout**", (route) => route.fulfill(gone));
      await page.route("**/rest/v1/**", (route) => {
        const method = route.request().method();
        if (!["GET", "HEAD", "OPTIONS"].includes(method)) written.push(`${method} ${route.request().url()}`);
        const headers = { "content-range": "*/0", "access-control-expose-headers": "content-range" };
        return route.fulfill({ status: method === "POST" ? 201 : 200, headers, json: [] });
      });
      // The answer about the account comes last, as it may.
      await page.route("**/auth/v1/user", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        await route.fulfill(gone);
      });
      return { question, written };
    }

    async function expectWordsKept(page: Page, written: string[]) {
      await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      expect(written).toEqual([]);
      await page.goto("/account");
      expect((await exportLibrary(page)).pairs).toHaveLength(3);
    }

    // It looks like a new, empty account, which takes the browser's words without a question. They were lost with it.
    test("doesn't get the browser's words on a reload", async ({ page }) => {
      const { written } = await deletedMeanwhile(page);
      await page.reload();
      await expectWordsKept(page, written);
    });

    test("doesn't get them by \"Combine them\" either", async ({ page }) => {
      const { question, written } = await deletedMeanwhile(page);
      await question.getByRole("button", { name: "Combine them" }).click();
      await expectWordsKept(page, written);
    });

    test("doesn't cost them by \"Use my account's words\"", async ({ page }) => {
      const { question, written } = await deletedMeanwhile(page);
      await question.getByRole("button", { name: "Use my account's words" }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click();
      await expectWordsKept(page, written);
    });
  });

  test("using the account's words deletes the browser's, after asking once more", async ({ page }) => {
    const { supabase } = await testAccountClient();
    await startLocal(page);
    await importList(page, words(2));
    await page.goto("/learn");
    await signIn(page);
    const question = page.getByRole("alertdialog", { name: "You have words in two places" });
    await question.getByRole("button", { name: "Use my account's words" }).click();
    await expect(page.getByRole("alertdialog", { name: "Delete 2 word pairs from this browser?" })).toBeVisible();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByRole("alertdialog")).toBeHidden();
    await expectBoardReady(page);
    const { count } = await supabase.from("word-pairs").select("word1", { count: "exact", head: true }).ilike("word1", `${E2E_PREFIX}%`);
    expect(count).toBe(0);
    const local = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const open = indexedDB.open("pair-learner");
          open.onsuccess = () => {
            const r = open.result.transaction("pairs").objectStore("pairs").count();
            r.onsuccess = () => resolve(r.result);
          };
        }),
    );
    expect(local).toBe(0);
  });
});

test("an account's library goes out and back the same way, and twice adds nothing", async ({ page }) => {
  const { supabase } = await testAccountClient();
  try {
    await importLibrary(page, libraryFile(LIBRARY.pairs, LIBRARY.tags));
    await page.getByRole("alertdialog").getByRole("button", { name: "Add to my library" }).click();
    await expect(page.getByText("Imported: 3 word pairs.")).toBeVisible();

    const exported = await exportLibrary(page);
    const ours = exported.pairs.filter((pair) => pair.word1.startsWith(E2E_PREFIX));
    expect(ours).toEqual(LIBRARY.pairs);
    expect(exported.tags.filter((name) => name.startsWith(E2E_PREFIX))).toEqual(LIBRARY.tags);
    expect(exported.pairs.length).toBeGreaterThanOrEqual(8 + 3); // the fixtures too: the whole library

    await importLibrary(page, libraryFile(exported.pairs, exported.tags));
    await expect(page.getByText("Nothing new to import: you already have all the pairs in this file.")).toBeVisible();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
  } finally {
    await cleanupE2EData(supabase);
  }
});

test.describe("the tour", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("starts once after starting without an account, and can be replayed from Settings to its end", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Start without an account" }).first().click();
    await page.getByRole("button", { name: "Start", exact: true }).click();
    const card = page.getByRole("dialog");
    await expect(card).toContainText("1 of 12");
    await expect(card).toContainText("Welcome to Pair Learner");
    await card.getByRole("button", { name: "Next" }).click();
    await expect(page).toHaveURL(/\/learn$/);
    await expect(card).toContainText("This is the Learn page");
    await card.getByRole("button", { name: "Skip tour" }).click();
    await expect(card).toBeHidden();

    // Not again by itself.
    await page.reload();
    await expect(page.getByRole("dialog")).toBeHidden();

    // From Settings, every step to the end, which leads back to Settings.
    await page.goto("/settings");
    await page.getByRole("button", { name: "Replay the tour" }).click();
    await expect(card).toContainText("1 of 11");
    const pages = [];
    for (let i = 1; i < 11; i++) {
      await card.getByRole("button", { name: "Next" }).click();
      pages.push(new URL(page.url()).pathname);
    }
    await expect(card).toContainText("That’s the tour!");
    expect([...new Set(pages)]).toEqual(["/learn", "/edit", "/account", "/settings"]);
    // The last highlight goes around the whole row, not only its words.
    const row = (await page.getByRole("button", { name: "Replay the tour" }).boundingBox())!;
    await expect
      .poll(async () => (await page.locator("[data-shown]").boundingBox())?.width ?? 0)
      .toBeGreaterThan(row.width - 40);
    await card.getByRole("button", { name: "Done" }).click();
    await expect(card).toBeHidden();
    await expect(page).toHaveURL(/\/settings$/);
  });
});

test.describe("the tour from the home page", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const [name, viewport] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 800 }]] as const) {
    test(`on a ${name}, shows the pages before anything is chosen, and leads back to the home page`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/");
      // The way in is at the top: Start now, then the tour.
      const start = page.getByRole("button", { name: "Start now" });
      const tour = page.getByRole("button", { name: "Take the tour first" });
      await expect(start).toBeInViewport({ ratio: 1 });
      await expect(tour).toBeInViewport({ ratio: 1 });
      expect((await tour.boundingBox())!.y).toBeGreaterThan((await start.boundingBox())!.y);

      await tour.click();
      const card = page.getByRole("dialog");
      await expect(card).toContainText("1 of 12");
      await expect(card).toContainText("Welcome to Pair Learner");
      // The home page is still the one of someone who hasn't chosen.
      await expect(start).toBeVisible();
      await card.getByRole("button", { name: "Next" }).click();
      await expect(page).toHaveURL(/\/learn$/);
      await expect(page.getByRole("heading", { level: 1, name: "Learn" })).toBeVisible();
      await card.getByRole("button", { name: "Next" }).click();
      await expect(card).toContainText("Play a round");
      await card.getByRole("button", { name: "Skip tour" }).click();

      // Back on the home page, with nothing chosen and nothing remembered but that the tour was seen.
      await expect(page).toHaveURL(/\/$/);
      await expect(start).toBeVisible();
      expect((await page.context().cookies()).map((cookie) => cookie.name)).not.toContain("pl-local");
      await page.reload();
      await expect(start).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Pages" })).toHaveCount(0);

      // Start now then goes straight to Learn: the tour doesn't come twice.
      await start.click();
      await page.getByRole("button", { name: "Start", exact: true }).click();
      await expect(page).toHaveURL(/\/learn$/);
      await expect(page.getByRole("dialog")).toBeHidden();
    });
  }
});

test.describe("Start learning without an account", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  // Its text is long: on a laptop it was a narrow column (owner, 2026-12-19). On a phone it stays as it was.
  test("the question where the words are kept is wider on a laptop than on a phone", async ({ page }) => {
    for (const [width, least, most] of [[1280, 440, 460], [1440, 440, 460], [375, 300, 320], [320, 270, 275]]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      await page.locator("button[data-start-local]").first().click();
      const dialog = page.getByRole("alertdialog", { name: "Saved in this browser only" });
      await expect(dialog).toBeVisible();
      await page.waitForTimeout(500); // it has grown to its size
      const box = (await dialog.boundingBox())!;
      expect(box.width, `${width}px`).toBeGreaterThanOrEqual(least);
      expect(box.width, `${width}px`).toBeLessThanOrEqual(most);
      await page.keyboard.press("Escape");
    }
  });

  test("says every time where the words are kept, from both places on the home page", async ({ page }) => {
    await startLocal(page);
    for (const place of [0, 1]) {
      await page.goto("/");
      await page.getByRole("button", { name: "Start learning" }).nth(place).click();
      const dialog = page.getByRole("alertdialog", { name: "Saved in this browser only" });
      await expect(dialog).toBeVisible();
      await expect(page).toHaveURL(/\/$/);
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL(/\/$/);
      await page.getByRole("button", { name: "Start learning" }).nth(place).click();
      await page.getByRole("button", { name: "Start", exact: true }).click();
      await expect(page).toHaveURL(/\/learn$/);
      await expect(page.getByRole("dialog")).toBeHidden(); // no tour again
    }
  });
});

test.describe("the tour's highlight", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  // A step reached once by going back from another page kept counting as "on another page": reached again from the
  // step before it, its highlight closed and opened again in the wrong place first (the owner's report, 2026-12-19).
  test("goes straight to a step that was reached from another page before", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "Take the tour first" }).click();
    const card = page.getByRole("dialog");
    const press = async (name: "Next" | "Back", title: string) => {
      await card.getByRole("button", { name }).click();
      await expect(card).toContainText(title);
    };
    for (const title of ["This is the Learn page", "Play a round", "Shape each round", "This is the Words page", "Add your own pairs", "Starter packs and lists", "Organize with tags", "This is the Account page"]) await press("Next", title);
    await press("Back", "Organize with tags");
    await expect(page.getByRole("heading", { level: 1, name: "Word Editor" })).toBeVisible();
    await expect(page.locator("[data-shown]")).toBeVisible();
    await press("Back", "Starter packs and lists");
    await page.waitForTimeout(600);
    // From here the highlight never closes on its way: watched for half a second, frame by frame.
    const closed = await page.evaluate(
      () =>
        new Promise<number>((done) => {
          let frames = 0;
          const from = performance.now();
          const watch = (now: number) => {
            const hole = document.querySelector("[class*='hole']");
            if (!hole?.hasAttribute("data-shown")) frames++;
            if (now - from < 500) requestAnimationFrame(watch);
            else done(frames);
          };
          (document.querySelector("[data-next]") as HTMLElement).click();
          requestAnimationFrame(watch);
        }),
    );
    await expect(card).toContainText("Organize with tags");
    expect(closed).toBe(0);
  });
});

test.describe("the tour on a slow connection", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  // The tab bar appears as the tour starts and used to load its pages ahead at that moment. Going to one of them just
  // then, with the page data slow to arrive, left that page empty (found 2026-12-18; no link loads ahead since 2026-12-19).
  test("every page is there, however quickly Next is pressed", async ({ page }) => {
    await page.route(/\.txt/, async (route) => {
      await new Promise((done) => setTimeout(done, 1500));
      await route.continue();
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Take the tour first" }).click();
    const card = page.getByRole("dialog");
    for (const title of ["Learn", "Learn", "Learn", "Word Editor", "Word Editor", "Word Editor", "Word Editor", "Account", "Account", "Settings", "Settings"]) {
      await card.getByRole("button", { name: "Next" }).click();
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    }
  });
});

// A page opened while it was being loaded ahead, with its data slow to arrive, stayed empty for good: only the tab bar,
// until a reload. The owner saw it on an iPhone now and then; in WebKit it came about 7 times in 8 with the data 1.5 s
// late and a tab tapped 2.5 s after opening (2026-12-19). No link loads its page ahead any more.
test.describe("pages on a slow connection", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  const pageData = (url: string) => /\.txt(\?|$)/.test(url);

  test("no page is loaded ahead: a page's data is asked for when its link is tapped", async ({ page }) => {
    const asked: string[] = [];
    page.on("request", (request) => pageData(request.url()) && asked.push(new URL(request.url()).pathname));
    await startLocal(page);
    asked.length = 0;
    for (const path of ["/learn", "/edit", "/account", "/settings", "/"]) {
      await page.goto(path);
      await page.mouse.move(200, 300);
      await page.waitForTimeout(1500);
    }
    expect(asked).toEqual([]);
    await page.goto("/learn");
    await page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: "Words" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Word Editor" })).toBeVisible();
    expect(asked.some((path) => path.includes("edit"))).toBe(true);
  });

  for (const wait of [0, 2500]) {
    test(`every tab's page is there when tapped ${wait} ms after opening, with page data 1.5 s late`, async ({ page }) => {
      await startLocal(page);
      await page.route(/\.txt/, async (route) => {
        await new Promise((done) => setTimeout(done, 1500));
        await route.continue();
      });
      await page.goto("/learn");
      await page.waitForTimeout(wait);
      for (const [tab, title] of [["Words", "Word Editor"], ["Account", "Account"], ["Settings", "Settings"], ["Learn", "Learn"], ["Words", "Word Editor"]]) {
        await page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: tab }).click({ noWaitAfter: true });
        // At once: the tapped tab is lit. Then its page.
        await expect(page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: tab })).toHaveAttribute("data-here", "true");
        await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      }
    });
  }

  test("a link in a page leads to its page too", async ({ page }) => {
    await startLocal(page);
    await page.route(/\.txt/, async (route) => {
      await new Promise((done) => setTimeout(done, 1500));
      await route.continue();
    });
    await page.goto("/learn");
    await page.waitForTimeout(2500);
    await page.getByRole("link", { name: /Add your own words/ }).click({ noWaitAfter: true });
    await expect(page.getByRole("heading", { level: 1, name: "Word Editor" })).toBeVisible();
  });
});

test.describe("combining a copy kept from another account", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.afterEach(async () => {
    const { supabase } = await testAccountClient();
    await cleanupE2EData(supabase);
  });

  test("works although the browser's pairs carry ids of rows in an account", async ({ page }) => {
    const { supabase } = await testAccountClient();
    // A pair of the account itself: its id is taken, as it was for a copy kept from another account.
    const { data: rows } = await supabase.from("word-pairs").select("id").limit(1);
    const takenId = rows![0].id as string;

    await startLocal(page);
    await page.evaluate(async (id) => {
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("pair-learner");
        open.onsuccess = () => {
          const tx = open.result.transaction("pairs", "readwrite");
          tx.objectStore("pairs").put({ id, word1: "e2e-kept", word2: "e2e-copy", tag_ids: [], user_id: "local", created_at: "2026-12-18T00:00:00.000000Z" });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      });
    }, takenId);

    await page.goto("/learn");
    const { email, password } = credentials();
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("textbox", { name: "Email" }).fill(email);
    await page.getByRole("textbox", { name: "Password" }).fill(password);
    await page.getByRole("dialog").getByRole("button", { name: "Sign in", exact: true }).click();
    const question = page.getByRole("alertdialog", { name: "You have words in two places" });
    await question.getByRole("button", { name: "Combine them" }).click();
    await expect(question).toBeHidden();
    const { count } = await supabase.from("word-pairs").select("id", { count: "exact", head: true }).eq("word1", "e2e-kept");
    expect(count).toBe(1);
  });
});
