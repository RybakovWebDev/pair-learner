// @vitest-environment jsdom
//
// The Word Editor page against an in-memory database: what it shows and what it saves, also when requests are slow or
// fail. The E2E tests cover the same page against the real database; failures can only be staged here.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { db } = await vi.hoisted(async () => {
  const { createFakeDatabase } = await import("./fakeDatabase");
  return { db: createFakeDatabase() };
});
vi.mock("@/utils/supabase/client", () => ({ supabase: db.client }));
vi.mock("@/contexts/UserContext", () => {
  const user = { id: "u" };
  return { useUserContext: () => ({ user, loading: false, setUser: () => {} }) };
});
vi.mock("next/navigation", () => {
  const router = { replace: vi.fn(), push: vi.fn() };
  return { useRouter: () => router };
});

import EditWords from "@/components/EditWords";

// --- helpers ---

const pair = (n: number, word1: string, word2: string, tag_ids: string[] = []) => ({
  id: `pair-${n}`,
  user_id: "u",
  word1,
  word2,
  tag_ids,
  created_at: new Date(Date.UTC(2025, 0, n)).toISOString(),
});
const tag = (id: string, name: string, n = 1) => ({ id, name, user_id: "u", created_at: new Date(Date.UTC(2025, 0, n)).toISOString() });
// Newest first on the page: Dog (2), Cat (1).
const CAT = pair(1, "Cat", "Gato");
const DOG = pair(2, "Dog", "Perro");

const word1s = () => [...document.querySelectorAll<HTMLInputElement>('input[id^="word1-"]')];
const word2Of = (row: Element) => row.querySelector<HTMLInputElement>('input[id^="word2-"]')!;
const word1Of = (row: Element) => row.querySelector<HTMLInputElement>('input[id^="word1-"]')!;
const numberOf = (row: Element) => row.querySelector('[class*="number"]')!.textContent;
/** Every pair on the page as "number word1/word2". */
const shown = () =>
  word1s().map((input) => {
    const row = input.closest("li")!;
    return `${numberOf(row)} ${input.value}/${word2Of(row).value}`;
  });
const rowOf = (word1: string) => word1s().find((input) => input.value === word1)!.closest("li")!;
const tagInputs = () => screen.queryAllByLabelText("Tag name") as HTMLInputElement[];
const shownTags = () => tagInputs().map((input) => `${numberOf(input.closest("li")!)} ${input.value}`);
const tagRow = (name: string) => tagInputs().find((input) => input.value === name)!.closest("li")!;
/** A button by its name. Those of Delete go on with the card's words: "Delete, Dog, Perro". */
const named = (name: string) => (full: string) => full === name || full.startsWith(`${name}, `);
const press = (row: HTMLElement, name: string) => fireEvent.click(within(row).getByRole("button", { name: named(name) }));
const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const type = (input: HTMLInputElement, value: string) => {
  act(() => input.focus());
  fireEvent.change(input, { target: { value } });
};
const leave = () => act(() => (document.activeElement as HTMLElement).blur());
const saved = () => db.rows("word-pairs").map((r) => `${r.word1}/${r.word2}`);
const updates = () => db.requests("update").map((request) => request.rows[0]);
const deletePair = (word1: string) => {
  press(rowOf(word1), "Delete");
  press(rowOf(word1), "Confirm delete");
};

/** Lets real time pass. Through waitFor, so React keeps updating the page meanwhile (inside `act` it would wait). */
async function pause(ms: number) {
  const end = Date.now() + ms;
  await waitFor(() => expect(Date.now()).toBeGreaterThan(end), { timeout: ms + 1000 });
}

async function openEditor() {
  render(<EditWords />);
  await waitFor(() => expect(word1s().length).toBeGreaterThan(0));
}
const openTags = () => fireEvent.click(screen.getByRole("tab", { name: "Tags" }));
const openWords = () => fireEvent.click(screen.getByRole("tab", { name: "Words" }));

/** Types a new pair and leaves its card. */
function addPair(word1: string, word2: string) {
  fireEvent.click(button("Add word pair"));
  const row = word1s()[0].closest("li")!;
  type(word1Of(row), word1);
  type(word2Of(row), word2);
  leave();
}

function addTag(name: string) {
  fireEvent.click(button("Add tag"));
  type(tagInputs()[0], name);
  leave();
}

const search = (query: string) =>
  fireEvent.change(document.querySelector("#search-input")!, { target: { value: query } });

/** Imports a file of `count` pairs: w0/v0, w1/v1 and so on. */
/** Through "Import a list": the file is chosen in its sheet, shown first, and saved with "Add to my words". Not awaited by
 * the tests, which wait for what the page says afterwards. */
function importFile(count: number) {
  const rows = Array.from({ length: count }, (_, i) => `w${i},v${i}`).join("\n");
  const file = new File([rows], "words.csv");
  void (async () => {
    fireEvent.click(button("Import a list"));
    const sheet = await screen.findByRole("dialog", { name: "Import a list" });
    fireEvent.change(sheet.querySelector('input[type="file"]')!, { target: { files: [file] } });
    fireEvent.click(await screen.findByRole("button", { name: /^Add to my words/ }));
  })();
}

/** jsdom doesn't scroll: the function returned says that the end of the list has come into view. */
function stubScrolling() {
  let seen = () => {};
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        seen = () => callback([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  return () => act(() => seen());
}

function hidePage() {
  const state = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  fireEvent(document, new Event("visibilitychange"));
  state.mockRestore();
}

beforeEach(() => {
  db.reset([CAT, DOG], [tag("t1", "Verbs")]);
  Element.prototype.scrollIntoView = () => {};
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
  vi.restoreAllMocks();
});

// --- tests ---

describe("loading", () => {
  it.each([
    ["the number of pairs", "word-pairs", "count"],
    ["the pairs", "word-pairs", "select"],
    ["the tags", "tags", "select"],
  ] as const)("shows an error with Retry in both sections when %s can't be loaded", async (_what, table, operation) => {
    db.failNext(table, operation);
    render(<EditWords />);
    expect(screen.getByLabelText("Loading word pairs")).toBeTruthy();
    expect(button("Add word pair").disabled).toBe(true);
    await waitFor(() => expect(screen.queryAllByText(/Failed to load your data/)).toHaveLength(2));
    expect(screen.queryByLabelText("Loading word pairs")).toBeNull();

    fireEvent.click(screen.getAllByRole("button", { name: "Retry" })[0]);
    await waitFor(() => expect(shown()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]));
    expect(shownTags()).toEqual(["1 Verbs"]);
    expect(button("Add word pair").disabled).toBe(false);
  });
});

describe("in React's strict mode (development)", () => {
  it("loads once, so a pair added right away isn't lost", async () => {
    render(
      <StrictMode>
        <EditWords />
      </StrictMode>,
    );
    await waitFor(() => expect(word1s().length).toBeGreaterThan(0));
    fireEvent.click(button("Add word pair"));
    await pause(50);
    expect(shown()[0]).toBe("3 /");
    // React also creates a second store, which it throws away.
    expect(db.requests("count").length).toBeLessThanOrEqual(2);
  });
});

describe("changing a pair", () => {
  it("saves when the focus leaves the card, trimmed, and not while it moves between the two words", async () => {
    await openEditor();
    type(word1Of(rowOf("Dog")), " Hound ");
    type(word2Of(rowOf(" Hound ")), "Sabueso");
    expect(db.requests("update")).toHaveLength(0);
    leave();
    expect(shown()[0]).toBe("2 Hound/Sabueso"); // at once
    await waitFor(() => expect(saved()).toContain("Hound/Sabueso"));
    expect(updates()).toEqual([{ word1: "Hound", word2: "Sabueso" }]); // only the words
  });

  it("sends nothing when nothing changed", async () => {
    await openEditor();
    act(() => word1Of(rowOf("Dog")).focus());
    leave();
    type(word1Of(rowOf("Dog")), "Dog ");
    leave();
    await pause(30);
    expect(shown()[0]).toBe("2 Dog/Perro");
    expect(db.requests("update")).toHaveLength(0);
  });

  it("moves on with Enter: to the second word, then saves", async () => {
    await openEditor();
    const row = rowOf("Dog");
    type(word1Of(row), "Hound");
    fireEvent.keyDown(word1Of(row), { key: "Enter" });
    expect(document.activeElement).toBe(word2Of(row));
    act(() => void fireEvent.keyDown(word2Of(row), { key: "Enter" }));
    await waitFor(() => expect(saved()).toContain("Hound/Perro"));
  });

  it("undoes with Escape", async () => {
    await openEditor();
    const row = rowOf("Dog");
    type(word2Of(row), "Chien");
    act(() => void fireEvent.keyDown(word2Of(row), { key: "Escape" }));
    await pause(30);
    expect(shown()[0]).toBe("2 Dog/Perro");
    expect(db.requests("update")).toHaveLength(0);
  });

  it("refuses an emptied word with a message, and puts it back when the section is switched", async () => {
    await openEditor();
    type(word1Of(rowOf("Dog")), " ");
    leave();
    expect(screen.getByText("Word 1 cannot be empty")).toBeTruthy();
    openTags();
    openWords();
    expect(shown()[0]).toBe("2 Dog/Perro");
    expect(screen.queryByText("Word 1 cannot be empty")).toBeNull();
    expect(db.requests("update")).toHaveLength(0);
  });

  it("saves one pair after the other when going straight from card to card", async () => {
    await openEditor();
    type(word2Of(rowOf("Dog")), "Chien");
    type(word2Of(rowOf("Cat")), "Chat");
    leave();
    expect(shown()).toEqual(["2 Dog/Chien", "1 Cat/Chat"]);
    await waitFor(() => expect(saved()).toEqual(["Cat/Chat", "Dog/Chien"]));
  });

  it("ends with the last change when several are made while a save is slow", async () => {
    await openEditor();
    const release = db.hold("word-pairs", "update");
    for (const word of ["Chien", "Cane", "Hund"]) {
      type(word2Of(rowOf("Dog")), word);
      leave();
    }
    release();
    await waitFor(() => expect(saved()).toContain("Dog/Hund"));
    expect(updates().map((row) => row.word2)).toEqual(["Chien", "Hund"]); // one at a time, in order
  });

  it("saves what's complete when the page is hidden or left", async () => {
    await openEditor();
    type(word2Of(rowOf("Dog")), "Chien");
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    await waitFor(() => expect(saved()).toContain("Dog/Chien"));
    type(word2Of(rowOf("Dog")), "Hund");
    cleanup();
    await waitFor(() => expect(saved()).toContain("Dog/Hund"));
  });
});

describe("adding a pair", () => {
  it("puts an empty card on top with the cursor in it, and adds it once both words are there", async () => {
    await openEditor();
    fireEvent.click(button("Add word pair"));
    expect(shown()).toEqual(["3 /", "2 Dog/Perro", "1 Cat/Gato"]);
    const row = word1s()[0].closest("li")!;
    expect(document.activeElement).toBe(word1Of(row));
    expect(button("Add word pair").disabled).toBe(true);

    type(word1Of(row), "Sun");
    leave();
    expect(screen.getByText("Word 2 cannot be empty")).toBeTruthy();
    expect(db.requests("insert")).toHaveLength(0);
    type(word2Of(row), "Sol");
    leave();
    expect(screen.queryByText("Word 2 cannot be empty")).toBeNull();
    expect(button("Add word pair").disabled).toBe(false);
    await waitFor(() => expect(db.rows("word-pairs").at(-1)).toMatchObject({ word1: "Sun", word2: "Sol", user_id: "u", tag_ids: [] }));
    expect(shown()).toEqual(["3 Sun/Sol", "2 Dog/Perro", "1 Cat/Gato"]);
    expect(word1s()[0].closest("li")).toBe(row); // the same card
  });

  it("adds it once, however often it's confirmed or changed while that's slow", async () => {
    await openEditor();
    const release = db.hold("word-pairs", "insert");
    addPair("Sun", "Sol");
    const row = rowOf("Sun");
    for (let i = 0; i < 2; i++) act(() => void fireEvent.keyDown(word2Of(row), { key: "Enter" }));
    type(word2Of(row), "Soleil");
    leave();
    release();
    await waitFor(() => expect(saved()).toEqual(["Cat/Gato", "Dog/Perro", "Sun/Soleil"]));
    expect(db.requests("insert")).toHaveLength(1);
  });

  it.each(["Escape", "Delete", "Enter", "switch"])("takes an empty card away: %s", async (how) => {
    await openEditor();
    fireEvent.click(button("Add word pair"));
    const row = word1s()[0].closest("li")!;
    if (how === "Delete") press(row, "Delete");
    else if (how === "switch") openTags();
    else act(() => void fireEvent.keyDown(how === "Enter" ? word2Of(row) : word1Of(row), { key: how }));
    await waitFor(() => expect(shown()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]));
    expect(button("Add word pair").disabled).toBe(false);
    expect(db.requests("insert")).toHaveLength(0);
  });

  it("can be deleted while it's still being added", async () => {
    await openEditor();
    const release = db.hold("word-pairs", "insert");
    addPair("Sun", "Sol");
    deletePair("Sun");
    release();
    await waitFor(() => expect(db.requests("delete")).toHaveLength(1));
    expect(saved()).toEqual(["Cat/Gato", "Dog/Perro"]);
    await waitFor(() => expect(shown()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]));
  });
});

describe("leaving a new card that's still empty", () => {
  /** A whole press, as a mouse or a finger makes it. `to` is where it comes up, for a swipe. */
  const tap = (target: Element, to = { clientX: 10, clientY: 10 }) => {
    fireEvent.pointerDown(target, { clientX: 10, clientY: 10 });
    const field = document.activeElement as HTMLElement;
    if (target !== field) act(() => field.blur());
    fireEvent.pointerUp(target, to);
  };
  const newCard = () => word1s()[0].closest("li")!;

  async function openNewCard() {
    db.reset([DOG, CAT]);
    await openEditor();
    fireEvent.click(button("Add word pair"));
    expect(word1s()).toHaveLength(3);
  }

  it("cancels it: with a click elsewhere", async () => {
    await openNewCard();
    tap(screen.getByRole("heading", { name: "Word Editor" }));
    await waitFor(() => expect(shown()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]));
    expect(button("Add word pair").disabled).toBe(false);
    expect(saved()).toEqual(["Dog/Perro", "Cat/Gato"]);
  });

  it("cancels it: with the Tab key", async () => {
    await openNewCard();
    act(() => word1Of(rowOf("Dog")).focus());
    await waitFor(() => expect(word1s()).toHaveLength(2));
  });

  it("keeps it while something in it is used, and cancels it after that", async () => {
    db.reset([DOG], [tag("t", "Animals")]);
    await openEditor();
    fireEvent.click(button("Add word pair"));
    tap(within(newCard()).getByRole("button", { name: /^Tags/ }));
    fireEvent.click(within(newCard()).getByRole("button", { name: /^Tags/ }));
    tap(within(newCard()).getByRole("checkbox", { name: "Animals" }));
    await pause(50);
    expect(word1s()).toHaveLength(2);
    tap(document.body);
    await waitFor(() => expect(word1s()).toHaveLength(1));
  });

  it("keeps it during a swipe, when the keyboard is put away, and in another window", async () => {
    await openNewCard();
    tap(document.body, { clientX: 10, clientY: 80 });
    await pause(50);
    expect(word1s()).toHaveLength(3);
    act(() => word1s()[0].focus());
    leave(); // "Done" on a phone's keyboard, or another window in front: nothing else takes the focus
    await pause(50);
    expect(word1s()).toHaveLength(3);
  });

  it("keeps one that has a word", async () => {
    await openNewCard();
    type(word1Of(newCard()), "Bird");
    tap(document.body);
    await screen.findByText("Word 2 cannot be empty");
    expect(word1s()).toHaveLength(3);
  });

  it("does the same for a new tag without a name", async () => {
    db.reset([DOG], [tag("t", "Animals")]);
    await openEditor();
    openTags();
    fireEvent.click(button("Add tag"));
    expect(tagInputs()).toHaveLength(2);
    tap(document.body);
    await waitFor(() => expect(shownTags()).toEqual(["1 Animals"]));
  });

  it("'Create a tag' keeps the pair that wants it, until Words is back and left", async () => {
    db.reset([DOG]);
    await openEditor();
    fireEvent.click(button("Add word pair"));
    press(newCard(), "Tags: none");
    press(newCard(), "Create a tag");
    type(tagInputs()[0], "Animals");
    tap(document.body);
    await waitFor(() => expect(db.rows("tags")).toHaveLength(1));
    expect(word1s()).toHaveLength(2);
    tap(screen.getByRole("tab", { name: "Words" }));
    openWords();
    await pause(50);
    expect(word1s()).toHaveLength(2);
    tap(document.body);
    await waitFor(() => expect(word1s()).toHaveLength(1));
  });
});

describe("when a save fails", () => {
  it("keeps the words of a changed pair, says so once, and can try again", async () => {
    await openEditor();
    db.failNext("word-pairs", "update");
    type(word2Of(rowOf("Dog")), "Chien");
    leave();
    await waitFor(() => expect(screen.queryAllByText(/Failed to update pair/)).toHaveLength(1));
    expect(shown()[0]).toBe("2 Dog/Chien");
    expect(saved()).toContain("Dog/Perro");
    press(rowOf("Dog"), "Try again");
    await waitFor(() => expect(saved()).toContain("Dog/Chien"));
    expect(screen.queryByText(/Failed to update pair/)).toBeNull();
  });

  it("keeps a new pair, and adds it on the next try", async () => {
    await openEditor();
    db.failNext("word-pairs", "insert");
    addPair("Sun", "Sol");
    await waitFor(() => expect(screen.queryAllByText(/Failed to add new pair/)).toHaveLength(1));
    expect(shown()[0]).toBe("3 Sun/Sol");
    press(rowOf("Sun"), "Try again");
    await waitFor(() => expect(saved()).toContain("Sun/Sol"));
    expect(shown()).toEqual(["3 Sun/Sol", "2 Dog/Perro", "1 Cat/Gato"]);
  });

  it("lets a new pair be deleted without asking", async () => {
    await openEditor();
    db.failNext("word-pairs", "insert");
    addPair("Sun", "Sol");
    await waitFor(() => expect(screen.queryAllByText(/Failed to add new pair/)).toHaveLength(1));
    press(rowOf("Sun"), "Delete");
    await waitFor(() => expect(shown()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]));
  });

  it("says so when the account is full", async () => {
    await openEditor();
    db.limitRows("word-pairs", 2);
    addPair("Sun", "Sol");
    await screen.findByText("Your library is full. It can hold 25,000 pairs.");
    expect(shown()[0]).toBe("3 Sun/Sol");
  });
});

describe("a pair's tags", () => {
  const tagsButton = (row: HTMLElement) => within(row).getByRole("button", { name: /^Tags:/ });
  const tick = (row: HTMLElement, name: string) => fireEvent.click(within(row).getByRole("checkbox", { name }));

  it("are saved as they're ticked, and shown on the card", async () => {
    await openEditor();
    const row = rowOf("Dog");
    expect(tagsButton(row).getAttribute("aria-label")).toBe("Tags: none");
    fireEvent.click(tagsButton(row));
    tick(row, "Verbs");
    expect(tagsButton(row).getAttribute("aria-label")).toBe("Tags: Verbs");
    await waitFor(() => expect(updates()).toEqual([{ tag_ids: ["t1"] }]));
    tick(row, "Verbs");
    await waitFor(() => expect(updates()).toEqual([{ tag_ids: ["t1"] }, { tag_ids: [] }]));
  });

  it("go back when saving them fails", async () => {
    await openEditor();
    db.failNext("word-pairs", "update");
    const row = rowOf("Dog");
    fireEvent.click(tagsButton(row));
    tick(row, "Verbs");
    await within(row).findByText("Failed to update tags. Please try again.");
    expect(tagsButton(row).getAttribute("aria-label")).toBe("Tags: none");
  });

  it("go along with a new pair", async () => {
    await openEditor();
    fireEvent.click(button("Add word pair"));
    const row = word1s()[0].closest("li")!;
    fireEvent.click(tagsButton(row));
    tick(row, "Verbs");
    type(word1Of(row), "Sun");
    type(word2Of(row), "Sol");
    leave();
    await waitFor(() => expect(db.rows("word-pairs").at(-1)).toMatchObject({ word1: "Sun", tag_ids: ["t1"] }));
  });

  it("without any tags, offer to create one", async () => {
    db.reset([CAT, DOG]);
    await openEditor();
    const row = rowOf("Dog");
    fireEvent.click(tagsButton(row));
    press(row, "Create a tag");
    expect(screen.getByRole("tab", { name: "Tags" }).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tagInputs()[0]);
  });
});

describe("deleting a pair", () => {
  // Every card has these buttons, and someone who can't see the card has only their names to tell them apart.
  it("says which pair or tag to a screen reader", async () => {
    const names = (row: HTMLElement) =>
      within(row).getAllByRole("button").map((el) => el.getAttribute("aria-label")).filter((name) => /delete/i.test(name ?? ""));
    await openEditor();
    expect(names(rowOf("Dog"))).toEqual(["Delete, Dog, Perro"]);
    fireEvent.click(button("Delete, Dog, Perro"));
    expect(names(rowOf("Dog"))).toEqual(["Cancel delete, Dog, Perro", "Confirm delete, Dog, Perro"]);
    fireEvent.click(button("Cancel delete, Dog, Perro"));

    // As it's typed, and without a comma for a word that isn't there.
    type(word2Of(rowOf("Dog")), " ");
    expect(names(rowOf("Dog"))).toEqual(["Delete, Dog"]);
    fireEvent.click(button("Add word pair"));
    expect(names(word1s()[0].closest("li")!)).toEqual(["Delete"]);

    fireEvent.click(screen.getByRole("tab", { name: "Tags" }));
    fireEvent.click(button("Delete, Verbs"));
    expect(names(tagRow("Verbs"))).toEqual(["Cancel delete, Verbs", "Confirm delete, Verbs"]);
  });

  it("asks first; Cancel takes the place of the Delete button", async () => {
    await openEditor();
    press(rowOf("Dog"), "Delete");
    press(rowOf("Dog"), "Cancel delete");
    expect(within(rowOf("Dog")).queryByRole("button", { name: named("Confirm delete") })).toBeNull();
    expect(db.requests("delete")).toHaveLength(0);
  });

  describe("a press anywhere else is Cancel too", () => {
    const isAsking = (row: HTMLElement) => within(row).queryByRole("button", { name: named("Confirm delete") }) !== null;
    const tap = (target: Element, to = { clientX: 10, clientY: 10 }) => {
      fireEvent.pointerDown(target, { clientX: 10, clientY: 10 });
      fireEvent.pointerUp(target, to);
      fireEvent.click(target);
    };

    it("on the page, and on the same card", async () => {
      await openEditor();
      for (const target of [() => document.body, () => word1Of(rowOf("Dog"))]) {
        press(rowOf("Dog"), "Delete");
        tap(target());
        await waitFor(() => expect(isAsking(rowOf("Dog"))).toBe(false));
      }
      expect(db.requests("delete")).toHaveLength(0);
    });

    it("for a tag", async () => {
      await openEditor();
      fireEvent.click(screen.getByRole("tab", { name: "Tags" }));
      press(tagRow("Verbs"), "Delete");
      tap(document.body);
      await waitFor(() => expect(isAsking(tagRow("Verbs"))).toBe(false));
    });

    it("but not a swipe, nor the buttons themselves", async () => {
      await openEditor();
      press(rowOf("Dog"), "Delete");
      tap(document.body, { clientX: 10, clientY: 80 });
      await pause(50);
      expect(isAsking(rowOf("Dog"))).toBe(true);
      tap(within(rowOf("Dog")).getByRole("button", { name: named("Confirm delete") }));
      await waitFor(() => expect(saved()).toEqual(["Cat/Gato"]));
    });

    it("and the Delete button of another card asks there instead", async () => {
      await openEditor();
      press(rowOf("Dog"), "Delete");
      tap(within(rowOf("Cat")).getByRole("button", { name: named("Delete") }));
      await pause(50);
      expect(isAsking(rowOf("Dog"))).toBe(false);
      expect(isAsking(rowOf("Cat"))).toBe(true);
    });
  });

  it("lowers the numbers together with the pair, once, also when it's confirmed twice", async () => {
    await openEditor();
    const release = db.hold("word-pairs", "delete");
    press(rowOf("Dog"), "Delete");
    const confirm = within(rowOf("Dog")).getByRole("button", { name: named("Confirm delete") });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(shown()).toEqual(["1 Cat/Gato"])); // before the database answers
    release();
    await waitFor(() => expect(saved()).toEqual(["Cat/Gato"]));
    expect(db.requests("delete")).toHaveLength(1);
  });

  it.each(["House", "Dog", "Cat"])("brings it back in its old place when that fails (%s)", async (word1) => {
    db.reset([CAT, DOG, pair(3, "House", "Casa")]);
    await openEditor();
    db.failNext("word-pairs", "delete");
    deletePair(word1);
    await waitFor(() => expect(screen.queryAllByText(/Failed to delete pair/)).toHaveLength(1));
    expect(shown()).toEqual(["3 House/Casa", "2 Dog/Perro", "1 Cat/Gato"]);
    deletePair(word1);
    await waitFor(() => expect(db.rows("word-pairs")).toHaveLength(2));
  });

  it("works on a pair with an emptied word", async () => {
    await openEditor();
    const row = rowOf("Dog");
    type(word2Of(row), "");
    leave();
    press(row, "Delete");
    press(row, "Confirm delete");
    await waitFor(() => expect(saved()).toEqual(["Cat/Gato"]));
  });
});

describe("selecting several pairs", () => {
  it("turns whole cards into buttons and the two main buttons into Delete and Cancel", async () => {
    await openEditor();
    type(word2Of(rowOf("Dog")), "Chien"); // an open change is saved first
    fireEvent.click(button("Select multiple"));
    await waitFor(() => expect(saved()).toContain("Dog/Chien"));
    expect(button("Delete 0 selected").disabled).toBe(true);
    const card = button("Select Dog, Chien");
    fireEvent.click(card);
    expect(card.getAttribute("aria-pressed")).toBe("true");
    expect(button("Delete 1 selected").disabled).toBe(false);
    fireEvent.click(button("Cancel selection"));
    expect(screen.queryByRole("button", { name: /^Select Dog/ })).toBeNull();
    expect(button("Select multiple")).toBeTruthy();
  });

  async function selectAll(count: number) {
    db.reset(Array.from({ length: count }, (_, i) => pair(i + 1, `w${i}`, `v${i}`)));
    await openEditor();
    while (word1s().length < count) {
      const before = word1s().length;
      fireEvent.click(button("Load more pairs"));
      await waitFor(() => expect(word1s().length).toBeGreaterThan(before));
    }
    fireEvent.click(button("Select multiple"));
    for (const card of screen.getAllByRole("button", { name: /^Select w/ })) fireEvent.click(card);
    fireEvent.click(button(`Delete ${count} selected`));
  }
  const confirm = async () => fireEvent.click(await screen.findByRole("button", { name: "Delete" }));

  it("deletes them 50 at a time", async () => {
    await selectAll(60);
    expect(await screen.findByText("Delete 60 word pairs?")).toBeTruthy();
    await confirm();
    await waitFor(() => expect(db.rows("word-pairs")).toHaveLength(0));
    expect(db.requests("delete").map((request) => request.ids.length)).toEqual([50, 10]);
    expect(screen.getByText("No word pairs yet.")).toBeTruthy();
  });

  it("brings back only those that weren't deleted when it breaks off", async () => {
    await selectAll(60);
    db.failNext("word-pairs", "delete", 1);
    await confirm();
    await waitFor(() => expect(db.rows("word-pairs")).toHaveLength(10));
    await waitFor(() => expect(shown()).toHaveLength(10));
    expect(shown()[0]).toBe("10 w9/v9");
    expect(screen.getAllByText(/Failed to delete pair/)).toHaveLength(10);
  });
});

describe("searching", () => {
  const settled = (expected: string[]) => waitFor(() => expect(shown()).toEqual(expected), { timeout: 2000 });

  it("finds pairs, numbers them from 1, and goes back to the list with the cross", async () => {
    await openEditor();
    search("gat");
    expect(shown()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]); // the old list stays until the results are there
    await settled(["1 Cat/Gato"]);
    fireEvent.click(button("Clear search"));
    await settled(["2 Dog/Perro", "1 Cat/Gato"]);
    expect(document.activeElement).toBe(document.querySelector("#search-input"));
  });

  it("shows a pair added just now under the same card, and keeps what's changed there", async () => {
    await openEditor();
    addPair("Sun", "Sol");
    await waitFor(() => expect(saved()).toContain("Sun/Sol"));
    search("sun");
    await settled(["1 Sun/Sol"]);
    type(word2Of(rowOf("Sun")), "Soleil");
    leave();
    search("");
    await settled(["3 Sun/Soleil", "2 Dog/Perro", "1 Cat/Gato"]);
    search("sun");
    await settled(["1 Sun/Soleil"]);
    deletePair("Sun");
    search("");
    await settled(["2 Dog/Perro", "1 Cat/Gato"]);
  });

  it("doesn't put a pair in the list that the list hadn't loaded yet", async () => {
    // 31 pairs: the oldest is on the second page.
    db.reset([pair(1, "Oldest", "Viejo"), ...Array.from({ length: 30 }, (_, i) => pair(i + 2, `w${i}`, `v${i}`))]);
    await openEditor();
    search("oldest");
    await settled(["1 Oldest/Viejo"]);
    db.failNext("word-pairs", "delete");
    deletePair("Oldest");
    await waitFor(() => expect(screen.queryAllByText(/Failed to delete pair/)).toHaveLength(1));
    search("");
    await waitFor(() => expect(shown()).toHaveLength(30));
    fireEvent.click(button("Load more pairs"));
    await waitFor(() => expect(shown()).toHaveLength(31));
    expect(shown().at(-1)).toBe("1 Oldest/Viejo");
  });

  it("says when nothing is found, and when it didn't work", async () => {
    await openEditor();
    search("zzz");
    await screen.findByText("No word pairs match your search.", undefined, { timeout: 2000 });
    db.failNext("word-pairs", "select");
    search("cat");
    await screen.findByText("The search didn't work. Please try again.", undefined, { timeout: 2000 });
  });

  it("draws a long list of results bit by bit, as it's scrolled to", async () => {
    const reach = stubScrolling();
    db.reset([DOG, ...Array.from({ length: 500 }, (_, i) => pair(i + 10, `Cat ${i}`, `Gato ${i}`))]);
    await openEditor();
    search("gato");
    await waitFor(() => expect(shown()[0]).toBe("1 Cat 499/Gato 499"), { timeout: 2000 });
    const atFirst = word1s().length;
    expect(atFirst).toBeLessThanOrEqual(100);
    reach();
    expect(word1s().length).toBeGreaterThan(atFirst);
    while (word1s().length < 500) reach();
    expect(shown().at(-1)).toBe("500 Cat 0/Gato 0");
    // Another search starts small again.
    search("cat");
    await waitFor(() => expect(word1s()).toHaveLength(atFirst), { timeout: 2000 });
  });

  it("ignores an answer that comes after the search was changed", async () => {
    await openEditor();
    const release = db.hold("word-pairs", "select");
    search("cat");
    await pause(400);
    search("");
    release();
    await pause(50);
    expect(shown()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]);
  });
});

describe("importing", () => {
  it("adds a small import to the list and the numbers", async () => {
    await openEditor();
    importFile(2);
    await screen.findByText("Success! Imported 2 pairs.");
    await waitFor(() => expect(shown()).toEqual(["4 W0/V0", "3 W1/V1", "2 Dog/Perro", "1 Cat/Gato"]));
  });

  it("starts the list again from the first page after more than a page", async () => {
    await openEditor();
    importFile(40);
    await screen.findByText("Success! Imported 40 pairs.");
    await waitFor(() => expect(shown()).toHaveLength(30));
    expect(shown()[0]).toBe("42 W0/V0");
    fireEvent.click(button("Load more pairs"));
    await waitFor(() => expect(shown()).toHaveLength(42));
    expect(shown().slice(-3)).toEqual(["3 W39/V39", "2 Dog/Perro", "1 Cat/Gato"]);
  });

  // The sheet takes the focus, so the card being typed in is left, and saved, before anything is imported.
  it("doesn't drop what's being typed: it's saved as the sheet opens", async () => {
    await openEditor();
    type(word2Of(rowOf("Dog")), "Chien");
    importFile(40);
    await screen.findByText("Success! Imported 40 pairs.");
    await waitFor(() => expect(shown()).toHaveLength(30));
    expect(saved()).toContain("Dog/Chien");
  });

  it("shows the pairs that were saved when it breaks off halfway", async () => {
    await openEditor();
    db.failNext("word-pairs", "insert", 1);
    importFile(600);
    await screen.findByText(/Only 500 of 600 pairs were imported/);
    await waitFor(() => expect(shown()[0]).toBe("502 W0/V0"));
  });

  it("offers Retry when the list can't be shown again afterwards", async () => {
    await openEditor();
    db.failNext("word-pairs", "count");
    importFile(40);
    fireEvent.click((await screen.findAllByRole("button", { name: "Retry" }))[0]);
    await waitFor(() => expect(shown()[0]).toBe("42 W0/V0"));
  });

  it("scrolls to the list, but not away from a report that says more than how many", async () => {
    const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
    await openEditor();
    importFile(2);
    await waitFor(() => expect(scroll).toHaveBeenCalledTimes(1));
    importFile(3);
    await screen.findByText("Success! Imported 1 pair. Duplicates skipped: 2.");
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  // What's shown before saving, and Back to choose again: nothing is saved until "Add to my words".
  it("shows what would be added first, with what's left out, and saves nothing on Back or Close", async () => {
    await openEditor();
    fireEvent.click(button("Import a list"));
    const sheet = await screen.findByRole("dialog", { name: "Import a list" });
    fireEvent.change(screen.getByLabelText("Paste a list"), { target: { value: "sun, sol\ncat,gato\nmoon, luna\nonly one\n" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Preview" }));
    const preview = await screen.findByRole("dialog", { name: "Preview" });
    expect([...preview.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["SunSol", "MoonLuna"]);
    within(preview).getByText("Duplicates skipped: 1.");
    within(preview).getByText("Incomplete rows skipped: 1.");
    within(preview).getByRole("button", { name: "Add to my words (2)" });

    fireEvent.click(within(preview).getByRole("button", { name: "Back" }));
    expect((screen.getByLabelText("Paste a list") as HTMLTextAreaElement).value).toContain("moon, luna"); // still there to edit
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await pause(50);
    expect(saved().sort()).toEqual(["Cat/Gato", "Dog/Perro"]);
  });

  it("is off while a new pair is open or a search is on", async () => {
    await openEditor();
    fireEvent.click(button("Add word pair"));
    expect(button("Import a list").disabled).toBe(true);
    expect(button("Starter packs").disabled).toBe(true);
  });
});

describe("tags", () => {
  async function openTagsSection() {
    await openEditor();
    openTags();
  }

  it("are added once they have a name, and renamed by typing", async () => {
    await openTagsSection();
    addTag(" Food ");
    expect(shownTags()).toEqual(["2 Food", "1 Verbs"]);
    await waitFor(() => expect(db.rows("tags").map((t) => t.name)).toEqual(["Verbs", "Food"]));
    type(tagInputs()[1], "Nouns");
    leave();
    await waitFor(() => expect(db.rows("tags").map((t) => t.name)).toEqual(["Nouns", "Food"]));
  });

  it("are added once when Enter is pressed twice", async () => {
    await openTagsSection();
    fireEvent.click(button("Add tag"));
    type(tagInputs()[0], "Food");
    for (let i = 0; i < 2; i++) act(() => void fireEvent.keyDown(tagInputs()[0], { key: "Enter" }));
    leave();
    await pause(50);
    expect(db.requests("insert")).toHaveLength(1);
    expect(screen.queryByText(/Failed/)).toBeNull();
  });

  it("refuse a repeated or empty name with a message", async () => {
    await openTagsSection();
    addTag("verbs ");
    expect(screen.getByText("A tag with this name already exists.")).toBeTruthy();
    expect(db.requests("insert")).toHaveLength(0);
    openWords(); // the unfinished one goes away
    openTags();
    await waitFor(() => expect(shownTags()).toEqual(["1 Verbs"]));
    type(tagInputs()[0], "");
    leave();
    expect(screen.getByText("Tag name cannot be empty.")).toBeTruthy();
  });

  it("keep the name when saving fails, and can be tried again", async () => {
    await openTagsSection();
    db.failNext("tags", "insert");
    addTag("Food");
    await screen.findByText(/Failed to add new tag/);
    press(tagRow("Food"), "Try again");
    await waitFor(() => expect(db.rows("tags")).toHaveLength(2));
    db.failNext("tags", "update");
    type(tagInputs()[0], "Meals");
    leave();
    await screen.findByText(/Failed to update tag/);
    expect(shownTags()[0]).toBe("2 Meals");
    press(tagRow("Meals"), "Try again");
    await waitFor(() => expect(db.rows("tags").map((t) => t.name)).toContain("Meals"));
  });

  it("say when there's no room for more", async () => {
    await openTagsSection();
    db.limitRows("tags", 1);
    addTag("Food");
    await screen.findByText("You can't add more tags. The limit is 200.");
  });

  it("are taken off every pair when they're deleted", async () => {
    db.reset([CAT, { ...DOG, tag_ids: ["t1"] }], [tag("t1", "Verbs")]);
    await openTagsSection();
    press(tagRow("Verbs"), "Delete");
    press(tagRow("Verbs"), "Confirm delete");
    await waitFor(() => expect(db.rows("tags")).toHaveLength(0));
    await waitFor(() => expect(db.rows("word-pairs").map((r) => r.tag_ids)).toEqual([[], []]));
    expect(within(rowOf("Dog")).getByRole("button", { name: "Tags: none", hidden: true })).toBeTruthy();
  });

  it("come back in their place when deleting fails", async () => {
    db.reset([CAT], [tag("t1", "A", 1), tag("t2", "B", 2), tag("t3", "C", 3)]);
    await openTagsSection();
    db.failNext("tags", "delete");
    press(tagRow("B"), "Delete");
    press(tagRow("B"), "Confirm delete");
    await screen.findByText(/Failed to delete tag/);
    expect(shownTags()).toEqual(["3 C", "2 B", "1 A"]);
  });

  it("can be searched when there are more than ten", async () => {
    db.reset([CAT], Array.from({ length: 11 }, (_, i) => tag(`t${i}`, i === 4 ? "Food" : `Tag ${i}`, i + 1)));
    await openTagsSection();
    fireEvent.change(screen.getByLabelText("Search tags"), { target: { value: "foo" } });
    await waitFor(() => expect(shownTags()).toEqual(["5 Food"]));
  });
});

// Found by a review on 2026-12-16: what can go wrong when requests are slow or fail while the user goes on working.
describe("slow or failing requests", () => {
  const tagsButton = (row: HTMLElement) => within(row).getByRole("button", { name: /^Tags:/ });
  const tick = (row: HTMLElement, name: string) => {
    if (!within(row).queryByRole("checkbox", { name })) fireEvent.click(tagsButton(row));
    fireEvent.click(within(row).getByRole("checkbox", { name }));
  };

  it("a tag that can't be saved doesn't take a word changed meanwhile with it", async () => {
    await openEditor();
    const release = db.hold("word-pairs", "update");
    db.failNext("word-pairs", "update");
    tick(rowOf("Dog"), "Verbs");
    type(word2Of(rowOf("Dog")), "Chien");
    leave();
    release();
    await waitFor(() => expect(saved()).toContain("Dog/Chien"));
    expect(tagsButton(rowOf("Dog")).getAttribute("aria-label")).toBe("Tags: none");
  });

  it.each(["one", "selected"])("a new pair whose delete fails isn't added a second time (%s)", async (how) => {
    await openEditor();
    const release = db.hold("word-pairs", "insert");
    db.failNext("word-pairs", "delete");
    addPair("Sun", "Sol");
    if (how === "one") deletePair("Sun");
    else {
      fireEvent.click(button("Select multiple"));
      fireEvent.click(button("Select Sun, Sol"));
      fireEvent.click(button("Delete 1 selected"));
      fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    }
    release();
    await waitFor(() => expect(screen.queryAllByText(/Failed to delete pair/)).toHaveLength(1));
    type(word2Of(rowOf("Sun")), "Soleil");
    leave();
    await waitFor(() => expect(saved()).toEqual(["Cat/Gato", "Dog/Perro", "Sun/Soleil"]));
    expect(db.requests("insert")).toHaveLength(1);
  });

  it("taking a deleted tag off the pairs doesn't undo a tag ticked meanwhile", async () => {
    // The clean-up reads all 12 pairs, then writes them 10 at a time in the order of their ids: pair-9 is in the second go.
    const pairs = Array.from({ length: 12 }, (_, i) => pair(i + 1, `w${i + 1}`, "v", ["t1"]));
    db.reset(pairs, [tag("t1", "Verbs", 1), tag("t2", "Food", 2)]);
    await openEditor();
    openTags();
    const release = db.hold("word-pairs", "update");
    press(tagRow("Verbs"), "Delete");
    press(tagRow("Verbs"), "Confirm delete");
    await waitFor(() => expect(db.rows("tags")).toHaveLength(1));
    await pause(50); // by now the first ten are waiting to be written
    openWords();
    tick(rowOf("w9"), "Food");
    release();
    await waitFor(() => expect(db.rows("word-pairs").every((r) => !r.tag_ids.includes("t1"))).toBe(true));
    await pause(50);
    expect(db.rows("word-pairs").find((r) => r.word1 === "w9")!.tag_ids).toEqual(["t2"]);
  });

  it("'Load more' doesn't bring a pair back that's being deleted", async () => {
    db.reset([pair(1, "Oldest", "Viejo"), ...Array.from({ length: 30 }, (_, i) => pair(i + 2, `w${i}`, `v${i}`))]);
    await openEditor();
    search("oldest");
    await waitFor(() => expect(shown()).toEqual(["1 Oldest/Viejo"]), { timeout: 2000 });
    const release = db.hold("word-pairs", "delete");
    deletePair("Oldest");
    search("");
    await waitFor(() => expect(shown()).toHaveLength(30));
    fireEvent.click(button("Load more pairs"));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Load more pairs" })).toBeNull());
    release();
    await waitFor(() => expect(db.rows("word-pairs")).toHaveLength(30));
    await pause(30);
    expect(shown()).toHaveLength(30);
  });

  describe("while the list starts again after a large import", () => {
    it("an unfinished new pair stays", async () => {
      await openEditor();
      const release = db.hold("word-pairs", "count");
      importFile(40);
      await screen.findByText("Success! Imported 40 pairs.");
      fireEvent.click(button("Add word pair"));
      const row = word1s()[0].closest("li")!;
      type(word1Of(row), "Half");
      leave();
      release();
      await waitFor(() => expect(shown().length).toBeGreaterThan(30));
      expect(shown().slice(0, 2)).toEqual(["43 Half/", "42 W0/V0"]);
    });

    it("a pair added meanwhile shows", async () => {
      await openEditor();
      const release = db.hold("word-pairs", "count");
      importFile(40);
      await screen.findByText("Success! Imported 40 pairs.");
      addPair("Sun", "Sol");
      release();
      await waitFor(() => expect(shown().length).toBeGreaterThan(20));
      await pause(50);
      expect(shown().some((text) => text.includes("Sun/Sol"))).toBe(true);
      expect(new Set(shown()).size).toBe(shown().length);
    });

    it("a change that couldn't be saved stays, with its message", async () => {
      await openEditor();
      type(word2Of(rowOf("Dog")), "Chien");
      db.failNext("word-pairs", "update"); // the save as the sheet opens and the card is left
      importFile(40);
      await screen.findByText("Success! Imported 40 pairs.");
      await waitFor(() => expect(shown().length).toBeGreaterThan(20));
      expect(shown().some((text) => text.includes("Dog/Chien"))).toBe(true);
      press(rowOf("Dog"), "Try again");
      await waitFor(() => expect(saved()).toContain("Dog/Chien"));
    });

    it("a search can be started", async () => {
      await openEditor();
      const release = db.hold("word-pairs", "count");
      importFile(40);
      await screen.findByText("Success! Imported 40 pairs.");
      search("gat");
      await waitFor(() => expect(shown()).toEqual(["1 Cat/Gato"]), { timeout: 2000 });
      release();
      await pause(50);
      expect(shown()).toEqual(["1 Cat/Gato"]);
      search("");
      await waitFor(() => expect(shown()[0]).toBe("42 W0/V0"));
    });
  });

  it("leaving the page tries a failed save again, and the browser asks before closing with unsaved words", async () => {
    await openEditor();
    const closing = () => {
      const event = new Event("beforeunload", { cancelable: true });
      fireEvent(window, event);
      return event.defaultPrevented;
    };
    expect(closing()).toBe(false);
    db.failNext("word-pairs", "update");
    type(word2Of(rowOf("Dog")), "Chien");
    leave();
    await waitFor(() => expect(screen.queryAllByText(/Failed to update pair/)).toHaveLength(1));
    expect(closing()).toBe(true);
    await waitFor(() => expect(saved()).toContain("Dog/Chien"));
    await pause(10);
    expect(closing()).toBe(false);
  });

  it("a message doesn't move a button away from under the mouse", async () => {
    await openEditor();
    fireEvent.click(button("Add word pair"));
    const row = word1s()[0].closest("li")!;
    type(word1Of(row), "Half");
    fireEvent.pointerDown(within(row).getByRole("button", { name: named("Delete") }));
    leave();
    expect(screen.queryByText("Word 2 cannot be empty")).toBeNull();
    fireEvent.pointerUp(document.body);
    await screen.findByText("Word 2 cannot be empty");
  });

  it("'Create a tag' keeps a half-typed new pair", async () => {
    db.reset([CAT]);
    await openEditor();
    fireEvent.click(button("Add word pair"));
    const row = word1s()[0].closest("li")!;
    type(word1Of(row), "Half");
    fireEvent.click(tagsButton(row));
    press(row, "Create a tag");
    expect(tagInputs()).toHaveLength(1);
    openWords();
    await pause(300); // a card that's taken away fades out first
    expect(shown()[0]).toBe("2 Half/");
  });
});

// Found by a second review on 2026-12-16. On a phone the answer to a request can get lost although it was carried out.
describe("changes made on another device", () => {
  const tagsButton = (row: HTMLElement) => within(row).getByRole("button", { name: /^Tags:/ });
  const tagsOf = (row: HTMLElement) => tagsButton(row).getAttribute("aria-label");
  const tick = (row: HTMLElement, name: string) => {
    if (!within(row).queryByRole("checkbox", { name })) fireEvent.click(tagsButton(row));
    fireEvent.click(within(row).getByRole("checkbox", { name }));
  };
  const stored = (id: string) => db.rows("word-pairs").find((row) => row.id === id)!;
  /** What another device does to a pair, without this page knowing. */
  const elsewhere = (id: string, fields: object) => void Object.assign(stored(id), fields);
  /** The tab comes back to the front. */
  const comeBack = () => act(() => void fireEvent(document, new Event("visibilitychange")));

  beforeEach(() => {
    db.reset([{ ...CAT }, { ...DOG }], [tag("t1", "Mine", 1), tag("t2", "Theirs", 2), tag("t3", "Old", 3)]);
  });

  describe("stay when the page still shows the pair as it was", () => {
    it("a tag, when another is ticked here", async () => {
      await openEditor();
      elsewhere("pair-1", { tag_ids: ["t2"] });
      tick(rowOf("Cat"), "Mine");
      await waitFor(() => expect(stored("pair-1").tag_ids).toEqual(["t2", "t1"]));
      await waitFor(() => expect(tagsOf(rowOf("Cat"))).toMatch(/Mine.*Theirs|Theirs.*Mine/)); // and it shows now
    });

    it("a tag, when another is unticked here, and one that was taken off stays off", async () => {
      elsewhere("pair-1", { tag_ids: ["t1", "t3"] });
      await openEditor();
      elsewhere("pair-1", { tag_ids: ["t1", "t2"] });
      tick(rowOf("Cat"), "Mine");
      await waitFor(() => expect(stored("pair-1").tag_ids).toEqual(["t2"]));
    });

    it("a tag, on a pair without tags in the database (null)", async () => {
      elsewhere("pair-1", { tag_ids: null });
      await openEditor();
      tick(rowOf("Cat"), "Mine");
      await waitFor(() => expect(stored("pair-1").tag_ids).toEqual(["t1"]));
    });

    it("a tag, through several quick ticks while saving is slow", async () => {
      await openEditor();
      elsewhere("pair-1", { tag_ids: ["t2"] });
      const release = db.hold("word-pairs", "update");
      tick(rowOf("Cat"), "Mine");
      tick(rowOf("Cat"), "Old");
      tick(rowOf("Cat"), "Mine");
      release();
      await waitFor(() => expect(stored("pair-1").tag_ids).toEqual(["t2", "t3"]));
    });

    it("a tag, when a tick couldn't be saved and the next one can", async () => {
      await openEditor();
      elsewhere("pair-1", { tag_ids: ["t2"] });
      db.failNext("word-pairs", "update");
      tick(rowOf("Cat"), "Mine");
      await waitFor(() => expect(screen.getByText(/Failed to update tags/)).toBeTruthy());
      expect(tagsOf(rowOf("Cat"))).toBe("Tags: none");
      tick(rowOf("Cat"), "Old");
      await waitFor(() => expect(stored("pair-1").tag_ids).toEqual(["t2", "t3"]));
    });

    it("a word, when the other one is changed here", async () => {
      await openEditor();
      elsewhere("pair-1", { word1: "Kitty", tag_ids: ["t2"] });
      type(word2Of(rowOf("Cat")), "Gatito");
      leave();
      await waitFor(() => expect(saved()).toContain("Kitty/Gatito"));
      expect(stored("pair-1").tag_ids).toEqual(["t2"]);
      expect(updates()).toEqual([{ word2: "Gatito" }]);
    });

    it("a pair deleted there stays deleted", async () => {
      await openEditor();
      db.rows("word-pairs").splice(0, 1);
      tick(rowOf("Cat"), "Mine");
      await pause(50);
      expect(saved()).toEqual(["Dog/Perro"]);
    });
  });

  describe("show when the tab comes back to the front", () => {
    it("words, tags, new pairs and deleted ones, with the cards that stay as they were", async () => {
      await openEditor();
      const card = rowOf("Cat");
      elsewhere("pair-1", { word2: "Gatito", tag_ids: ["t4"] });
      db.rows("tags").push(tag("t4", "New", 4));
      db.rows("word-pairs").splice(1, 1, pair(3, "Sun", "Sol"));
      comeBack();
      await waitFor(() => expect(shown()).toEqual(["2 Sun/Sol", "1 Cat/Gatito"]));
      expect(rowOf("Cat")).toBe(card);
      expect(tagsOf(card)).toBe("Tags: New");
    });

    it("in an open search too", async () => {
      await openEditor();
      search("gat");
      await waitFor(() => expect(shown()).toHaveLength(1));
      elsewhere("pair-1", { tag_ids: ["t2"] });
      elsewhere("pair-2", { word2: "Gatazo" });
      comeBack();
      await waitFor(() => expect(shown()).toHaveLength(2));
      expect(tagsOf(rowOf("Cat"))).toBe("Tags: Theirs");
      search("");
      await waitFor(() => expect(shown()).toEqual(["2 Dog/Gatazo", "1 Cat/Gato"]));
    });

    it("but only once the cursor has left a card, and what's typed there is saved", async () => {
      await openEditor();
      type(word2Of(rowOf("Cat")), "Gatito");
      elsewhere("pair-1", { word1: "Kitty" });
      elsewhere("pair-2", { word1: "Hound" });
      comeBack();
      await pause(50);
      expect(shown()).toEqual(["2 Dog/Perro", "1 Cat/Gatito"]);
      leave();
      await waitFor(() => expect(shown()).toEqual(["2 Hound/Perro", "1 Kitty/Gatito"]));
      expect(saved()).toEqual(["Kitty/Gatito", "Hound/Perro"]);
    });

    it("and an unfinished new pair, a failed save and an unsaved tag stay", async () => {
      await openEditor();
      db.failNext("word-pairs", "update");
      type(word2Of(rowOf("Cat")), "Gatito");
      leave();
      await waitFor(() => expect(screen.getByText(/Failed to update pair/)).toBeTruthy());
      fireEvent.click(button("Add word pair"));
      type(word1s()[0], "Half");
      leave();
      elsewhere("pair-2", { word1: "Hound" });
      comeBack();
      await waitFor(() => expect(shown()).toEqual(["3 Half/", "2 Hound/Perro", "1 Cat/Gatito"]));
      expect(screen.getByText(/Failed to update pair/)).toBeTruthy();
    });

    it("with as many pairs as were loaded before, and room for the new ones", async () => {
      db.reset(Array.from({ length: 45 }, (_, i) => pair(i + 1, `w${i + 1}`, "v")), []);
      await openEditor();
      expect(shown()).toHaveLength(30);
      db.rows("word-pairs").push(pair(46, "w46", "v"));
      comeBack();
      await waitFor(() => expect(shown()).toHaveLength(31));
      expect(shown()[0]).toBe("46 w46/v");
      fireEvent.click(button("Load more pairs"));
      await waitFor(() => expect(shown()).toHaveLength(46));
      expect(new Set(shown()).size).toBe(46);
    });

    it("and without a connection the page stays as it is", async () => {
      await openEditor();
      db.failNext("word-pairs", "select");
      comeBack();
      await pause(50);
      expect(shown()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]);
      expect(screen.queryByRole("button", { name: /Retry/ })).toBeNull();
    });

    it("but a tick made while the answer is on its way isn't lost", async () => {
      await openEditor();
      db.freeze("word-pairs");
      comeBack();
      await pause(20);
      tick(rowOf("Cat"), "Mine");
      db.thaw();
      await waitFor(() => expect(stored("pair-1").tag_ids).toEqual(["t1"]));
      await pause(50);
      expect(tagsOf(rowOf("Cat"))).toBe("Tags: Mine");
    });
  });
});

describe("when an answer gets lost, or two things go wrong at once", () => {
  it.each(["Try again", "hiding the page"])("a new pair isn't stored twice (%s)", async (how) => {
    await openEditor();
    db.loseReply("word-pairs", "insert");
    addPair("New", "Nuevo");
    await screen.findByText("Failed to add new pair. Please try again.");
    if (how === "Try again") press(rowOf("New"), "Try again");
    else act(() => void hidePage());
    await waitFor(() => expect(screen.queryByText("Failed to add new pair. Please try again.")).toBeNull());
    expect(saved().filter((words) => words === "New/Nuevo")).toHaveLength(1);
  });

  it("words changed before the next try are the ones that end up stored", async () => {
    await openEditor();
    db.loseReply("word-pairs", "insert");
    addPair("New", "Nuevo");
    await screen.findByText("Failed to add new pair. Please try again.");
    type(word2Of(rowOf("New")), "Nueva");
    leave();
    await waitFor(() => expect(saved()).toEqual(["Cat/Gato", "Dog/Perro", "New/Nueva"]));
  });

  it("deleting such a pair also removes what was stored", async () => {
    await openEditor();
    db.loseReply("word-pairs", "insert");
    addPair("New", "Nuevo");
    await screen.findByText("Failed to add new pair. Please try again.");
    press(rowOf("New"), "Delete");
    await waitFor(() => expect(shown()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]));
    await waitFor(() => expect(saved()).toEqual(["Cat/Gato", "Dog/Perro"]));
  });

  it("a new tag can be saved after all", async () => {
    await openEditor();
    openTags();
    db.loseReply("tags", "insert");
    addTag("Nouns");
    await screen.findByText("Failed to add new tag. Please try again.");
    press(tagRow("Nouns"), "Try again");
    await pause(50);
    expect(screen.queryByText("Failed to add new tag. Please try again.")).toBeNull();
    expect(db.rows("tags").map((t) => t.name)).toEqual(["Verbs", "Nouns"]);
  });

  it("deleting such a tag also removes what was stored", async () => {
    await openEditor();
    openTags();
    db.loseReply("tags", "insert");
    addTag("Nouns");
    await screen.findByText("Failed to add new tag. Please try again.");
    press(tagRow("Nouns"), "Delete");
    await waitFor(() => expect(db.rows("tags").map((t) => t.name)).toEqual(["Verbs"]));
  });

  it.each(["one", "selected"])("a changed word is still saved when deleting its pair fails as well (%s)", async (how) => {
    await openEditor();
    db.failNext("word-pairs", "update");
    db.failNext("word-pairs", "delete");
    type(word2Of(rowOf("Dog")), "Perra");
    leave();
    await screen.findByText("Failed to update pair. Please try again.");
    if (how === "one") deletePair("Dog");
    else {
      fireEvent.click(button("Select multiple"));
      fireEvent.click(button("Select Dog, Perra"));
      fireEvent.click(button("Delete 1 selected"));
      fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    }
    await waitFor(() => expect(saved()).toEqual(["Cat/Gato", "Dog/Perra"]));
    expect(rowOf("Dog")).toBeTruthy();
  });

  it("a new pair deleted with Select while it's being added doesn't come back when adding it fails", async () => {
    await openEditor();
    const release = db.hold("word-pairs", "insert");
    db.failNext("word-pairs", "insert");
    addPair("New", "Nuevo");
    fireEvent.click(button("Select multiple"));
    fireEvent.click(button("Select New, Nuevo"));
    fireEvent.click(button("Delete 1 selected"));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await act(async () => release());
    await pause(50);
    act(() => void hidePage());
    await pause(50);
    expect(saved()).toEqual(["Cat/Gato", "Dog/Perro"]);
  });

  it("a slow search doesn't put an old word back on a card", async () => {
    await openEditor();
    const releaseUpdate = db.hold("word-pairs", "update");
    type(word2Of(rowOf("Dog")), "Perra");
    leave();
    db.freeze("word-pairs"); // the search reads the row before the save arrives...
    search("dog");
    await pause(400);
    await act(async () => releaseUpdate());
    await pause(50);
    expect(saved()).toContain("Dog/Perra");
    await act(async () => db.thaw()); // ...and its answer comes after it
    await waitFor(() => expect(shown()).toEqual(["1 Dog/Perra"]));
  });
});

describe("undoing a deletion", () => {
  const undo = async () => fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
  const isGone = () => waitFor(() => expect(screen.queryByRole("button", { name: "Undo" })).toBeNull());

  it("brings a pair back as it was, in its place, also what the page doesn't know about", async () => {
    db.reset([{ ...CAT, category: "pets", tag_ids: ["t1"] }, DOG], [tag("t1", "Verbs")]);
    await openEditor();
    const before = { ...db.rows("word-pairs")[0] };
    deletePair("Cat");
    await screen.findByText("Deleted “Cat – Gato”");
    expect(saved()).toEqual(["Dog/Perro"]);
    await undo();
    await waitFor(() => expect(shown()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]));
    expect(db.rows("word-pairs").find((row) => row.id === CAT.id)).toEqual(before);
    await isGone();
  });

  it("brings several selected pairs back", async () => {
    await openEditor();
    fireEvent.click(button("Select multiple"));
    fireEvent.click(button("Select Dog, Perro"));
    fireEvent.click(button("Select Cat, Gato"));
    fireEvent.click(button("Delete 2 selected"));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await screen.findByText("Deleted 2 pairs");
    expect(saved()).toEqual([]);
    await undo();
    await waitFor(() => expect(shown()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]));
    expect(saved().sort()).toEqual(["Cat/Gato", "Dog/Perro"]);
  });

  it("brings a tag back on exactly the pairs that had it, with what was changed meanwhile", async () => {
    db.reset([pair(1, "Cat", "Gato", ["t1", "t2"]), pair(2, "Dog", "Perro", ["t2"]), pair(3, "Sun", "Sol", ["t1"])], [tag("t2", "Pets", 2), tag("t1", "Verbs")]);
    await openEditor();
    openTags();
    press(tagRow("Verbs"), "Delete");
    press(tagRow("Verbs"), "Confirm delete");
    await screen.findByText("Deleted the tag “Verbs”");
    await waitFor(() => expect(db.rows("word-pairs").map((row) => row.tag_ids)).toEqual([["t2"], ["t2"], []]));
    openWords();
    fireEvent.click(within(rowOf("Cat")).getByRole("button", { name: /^Tags/ }));
    fireEvent.click(within(rowOf("Cat")).getByRole("checkbox", { name: "Pets" })); // off
    await waitFor(() => expect(db.rows("word-pairs")[0].tag_ids).toEqual([]));
    await undo();
    await waitFor(() => expect(db.rows("word-pairs").map((row) => row.tag_ids)).toEqual([["t1"], ["t2"], ["t1"]]));
    expect(db.rows("tags").find((row) => row.name === "Verbs")).toEqual(tag("t1", "Verbs"));
    openTags();
    expect(shownTags()).toEqual(["2 Pets", "1 Verbs"]);
  });

  it("a pair brought back before its deleted tag gets the tag again with it", async () => {
    db.reset([pair(1, "Cat", "Gato", ["t1"]), DOG], [tag("t1", "Verbs")]);
    await openEditor();
    deletePair("Cat");
    await screen.findByText("Deleted “Cat – Gato”");
    openTags();
    press(tagRow("Verbs"), "Delete");
    press(tagRow("Verbs"), "Confirm delete");
    await screen.findByText("Deleted the tag “Verbs”");
    const undoOf = (text: string) => within(screen.getByText(text).closest("[data-toast]") as HTMLElement).getByRole("button", { name: "Undo" });
    fireEvent.click(undoOf("Deleted “Cat – Gato”"));
    await waitFor(() => expect(db.rows("word-pairs").find((row) => row.word1 === "Cat")?.tag_ids).toEqual([]));
    fireEvent.click(undoOf("Deleted the tag “Verbs”"));
    await waitFor(() => expect(db.rows("word-pairs").find((row) => row.word1 === "Cat")?.tag_ids).toEqual(["t1"]));
  });

  it("says so when it fails, and can be tried again", async () => {
    await openEditor();
    deletePair("Dog");
    await screen.findByText("Deleted “Dog – Perro”");
    db.loseReply("word-pairs", "insert"); // it arrived, but the page can't know
    await undo();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(shown()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]));
    expect(saved().filter((words) => words === "Dog/Perro")).toHaveLength(1);
  });

  it("with the keyboard also works while the delete is still on its way, and doesn't linger when that fails", async () => {
    await openEditor();
    const undoKey = () => fireEvent.keyDown(document.body, { key: "z", code: "KeyZ", ctrlKey: true });
    const release = db.hold("word-pairs", "delete");
    deletePair("Dog");
    undoKey();
    await act(async () => release());
    await waitFor(() => expect(shown()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]));
    expect(saved().sort()).toEqual(["Cat/Gato", "Dog/Perro"]);

    const releaseAgain = db.hold("word-pairs", "delete");
    db.failNext("word-pairs", "delete");
    deletePair("Dog");
    undoKey();
    await act(async () => releaseAgain());
    await screen.findByText("Failed to delete pair. Please try again.");
    deletePair("Cat"); // a later one isn't undone by itself
    await screen.findByText("Deleted “Cat – Gato”");
    await pause(50);
    expect(saved()).toEqual(["Dog/Perro"]);
  });

  it("isn't offered when the delete itself failed", async () => {
    await openEditor();
    db.failNext("word-pairs", "delete");
    deletePair("Dog");
    await screen.findByText("Failed to delete pair. Please try again.");
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });
});

describe("how often a tag is used", () => {
  it("is on its card, also for pairs that aren't loaded, and up to date", async () => {
    const more = Array.from({ length: 40 }, (_, i) => pair(i + 3, `w${i}`, `v${i}`, ["t1"]));
    db.reset([pair(1, "Cat", "Gato", ["t1", "t2"]), DOG, ...more], [tag("t3", "Unused", 3), tag("t2", "Pets", 2), tag("t1", "Verbs")]);
    await openEditor();
    openTags();
    await waitFor(() => expect(tagRow("Verbs").textContent).toContain("Used by 41 pairs"));
    expect(tagRow("Pets").textContent).toContain("Used by 1 pair");
    expect(tagRow("Unused").textContent).toContain("Not used by any pairs");

    openWords();
    fireEvent.click(within(rowOf("w39")).getByRole("button", { name: /^Tags/ }));
    fireEvent.click(within(rowOf("w39")).getByRole("checkbox", { name: "Pets" }));
    openTags();
    await waitFor(() => expect(tagRow("Pets").textContent).toContain("Used by 2 pairs"));
  });

  it("is zero for a new tag", async () => {
    await openEditor();
    openTags();
    addTag("Nouns");
    await waitFor(() => expect(tagRow("Nouns").textContent).toContain("Not used by any pairs"));
  });
});

it("shows 'No tags' only once the last tag has left", async () => {
  db.reset([pair(1, "Cat", "Gato", ["t1"])], [tag("t1", "Verbs")]);
  await openEditor();
  expect(within(rowOf("Cat")).queryByText("No tags")).toBeNull();
  fireEvent.click(within(rowOf("Cat")).getByRole("button", { name: /^Tags/ }));
  fireEvent.click(within(rowOf("Cat")).getByRole("checkbox", { name: "Verbs" }));
  expect(within(rowOf("Cat")).queryByText("No tags")).toBeNull();
  await waitFor(() => expect(within(rowOf("Cat")).getByText("No tags")).toBeTruthy());
});
