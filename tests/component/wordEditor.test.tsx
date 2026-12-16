// @vitest-environment jsdom
//
// The Word Editor page against an in-memory database: what it shows and saves when requests fail, and the pair numbers.
// The E2E tests cover the same page against the real database; failures can only be staged here.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

const LOAD_ERROR = /Failed to load your data/;

const pair = (n: number, word1: string, word2: string, tag_ids: string[] = []) => ({
  id: `pair-${n}`,
  user_id: "u",
  word1,
  word2,
  tag_ids,
  created_at: new Date(Date.UTC(2025, 0, n)).toISOString(),
});
const tag = (id: string, name: string) => ({ id, name, user_id: "u", created_at: "2025-01-01T00:00:00Z" });
// Newest first on the page: Dog (2), Cat (1).
const CAT = pair(1, "Cat", "Gato");
const DOG = pair(2, "Dog", "Perro");

const wordInputs = () => [...document.querySelectorAll<HTMLInputElement>('input[id^="word1-"]')];
/** Every pair on the page as "number word1/word2". */
const shownPairs = () =>
  wordInputs().map((input) => {
    const row = input.closest("li")!;
    const number = [...row.querySelectorAll("p")].at(-1)!.textContent;
    return `${number} ${input.value}/${row.querySelector<HTMLInputElement>('input[id^="word2-"]')!.value}`;
  });
const shownTags = () => screen.queryAllByPlaceholderText("Tag names must be unique").map((i) => (i as HTMLInputElement).value);
const rowOf = (word1: string) => wordInputs().find((input) => input.value === word1)!.closest("li")!;
const tagRowOf = (name: string) =>
  (screen.getAllByPlaceholderText("Tag names must be unique") as HTMLInputElement[])
    .find((input) => input.value === name)!
    .closest("li")!;
const press = (row: HTMLElement, name: string) => fireEvent.click(within(row).getByRole("button", { name }));
const type = (row: HTMLElement, field: "word1" | "word2", value: string) =>
  fireEvent.change(row.querySelector(`input[id^="${field}-"]`)!, { target: { value } });
const typeTag = (row: HTMLElement, value: string) =>
  fireEvent.change(within(row).getByPlaceholderText("Tag names must be unique"), { target: { value } });
const isEditing = (row: HTMLElement) => within(row).queryByRole("button", { name: "Confirm edit" }) !== null;
const mainButton = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

async function openEditor() {
  render(<EditWords />);
  await waitFor(() => expect(wordInputs().length).toBeGreaterThan(0));
  await waitFor(() => expect(mainButton("Add word pair").disabled).toBe(false));
}

/** Lets real time pass. Through waitFor, so React keeps updating the page meanwhile (inside `act` it would wait). */
async function pause(ms: number) {
  const end = Date.now() + ms;
  await waitFor(() => expect(Date.now()).toBeGreaterThan(end), { timeout: ms + 1000 });
}

/** Switches to the other section and waits until the switch has finished (clicks on the tabs are ignored until then). */
async function openSection(name: "Words" | "Tags") {
  fireEvent.click(screen.getByRole("tab", { name }));
  await pause(800);
}

async function openTags() {
  await openSection("Tags");
  expect(shownTags().length).toBeGreaterThan(0);
}

function startNewPair(word1: string, word2: string) {
  fireEvent.click(mainButton("Add word pair"));
  return waitFor(() => {
    const row = rowOf("");
    type(row, "word1", word1);
    type(row, "word2", word2);
    return row;
  });
}

/** Types in the search field and waits for the page to show exactly `expected`. */
async function search(query: string, expected: string[]) {
  fireEvent.change(document.querySelector("#search-input")!, { target: { value: query } });
  await waitFor(() => expect(shownPairs()).toEqual(expected), { timeout: 3000 });
}

beforeEach(() => {
  db.reset([CAT, DOG], [tag("t1", "Verbs")]);
  Element.prototype.scrollIntoView = () => {};
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// --- tests ---

describe("loading", () => {
  it.each([
    ["the number of pairs", "word-pairs", "count"],
    ["the pairs", "word-pairs", "select"],
    ["the tags", "tags", "select"],
  ] as const)("shows an error with Retry when %s can't be loaded", async (_what, table, operation) => {
    db.failNext(table, operation);
    render(<EditWords />);
    await waitFor(() => expect(screen.queryByText(LOAD_ERROR)).not.toBeNull());
    expect(screen.queryByText(/Loading word pairs/)).toBeNull();

    fireEvent.click(mainButton("Retry"));
    await waitFor(() => expect(shownPairs()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]));
    expect(screen.queryByText(LOAD_ERROR)).toBeNull();
    expect(mainButton("Add word pair").disabled).toBe(false);
  });

  it("shows the error in the Tags section too", async () => {
    db.failNext("tags", "select");
    render(<EditWords />);
    await waitFor(() => expect(screen.queryByText(LOAD_ERROR)).not.toBeNull());
    await openSection("Tags");
    expect(document.querySelector("#search-input")).toBeNull();
    expect(screen.queryByText(LOAD_ERROR)).not.toBeNull();

    fireEvent.click(mainButton("Retry"));
    await waitFor(() => expect(shownTags()).toEqual(["Verbs"]));
  });
});

/** Imports a file of `count` pairs: w0/v0, w1/v1 and so on. */
function importFile(count: number) {
  const rows = Array.from({ length: count }, (_, i) => `w${i},v${i}`).join("\n");
  const file = new File([rows], "words.csv");
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
}

describe("importing", () => {
  it("doesn't drop what's being typed: the list waits until that pair is closed", async () => {
    await openEditor();
    press(rowOf("Dog"), "Edit");
    await waitFor(() => expect(isEditing(rowOf("Dog"))).toBe(true));
    type(rowOf("Dog"), "word2", "Chien");
    importFile(40);
    await waitFor(() => expect(screen.queryByText("Success! Imported 40 pairs.")).not.toBeNull());
    await pause(100);
    expect(shownPairs()).toEqual(["2 Dog/Chien", "1 Cat/Gato"]);

    press(rowOf("Dog"), "Confirm edit");
    await waitFor(() => expect(shownPairs()).toHaveLength(30));
    expect(shownPairs()[0]).toBe("42 W0/V0");
    expect(db.rows("word-pairs").find((r) => r.word1 === "Dog")!.word2).toBe("Chien");
  });

  it("shows the pairs that were saved when it breaks off halfway", async () => {
    await openEditor();
    db.failNext("word-pairs", "insert", 1);
    importFile(600);
    await waitFor(() => expect(screen.queryByText(/Only 500 of 600 pairs were imported/)).not.toBeNull());
    await waitFor(() => expect(shownPairs()[0]).toBe("502 W0/V0"));
  });

  it("offers Retry when the list can't be shown again afterwards", async () => {
    await openEditor();
    db.failNext("word-pairs", "count");
    importFile(40);
    await waitFor(() => expect(screen.queryByText(LOAD_ERROR)).not.toBeNull());
    fireEvent.click(mainButton("Retry"));
    await waitFor(() => expect(shownPairs()[0]).toBe("42 W0/V0"));
  });

  it("scrolls to the list, but not away from a report that says more than how many", async () => {
    const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
    await openEditor();
    importFile(2);
    await waitFor(() => expect(scroll).toHaveBeenCalledTimes(1));
    importFile(3);
    await waitFor(() => expect(screen.queryByText("Success! Imported 1 pair. Duplicates skipped: 2.")).not.toBeNull());
    await pause(600);
    expect(scroll).toHaveBeenCalledTimes(1);
  });
});

describe("when the account is full", () => {
  it("adding a pair says so and keeps the words", async () => {
    await openEditor();
    db.limitRows("word-pairs", 2);
    press(await startNewPair("Sun", "Sol"), "Confirm edit");
    await waitFor(() => expect(screen.queryByText("Your library is full. It can hold 25,000 pairs.")).not.toBeNull());
    expect(isEditing(rowOf("Sun"))).toBe(true);
  });

  it("adding a tag says so and keeps the name", async () => {
    await openEditor();
    await openTags();
    db.limitRows("tags", 1);
    fireEvent.click(mainButton("Add tag"));
    await waitFor(() => expect(shownTags()).toContain(""));
    typeTag(tagRowOf(""), "Food");
    press(tagRowOf("Food"), "Confirm edit");
    await waitFor(() => expect(screen.queryByText("You can't add more tags. The limit is 200.")).not.toBeNull());
    expect(isEditing(tagRowOf("Food"))).toBe(true);
  });
});

describe("deleting many selected pairs", () => {
  async function selectAll(count: number) {
    db.reset(Array.from({ length: count }, (_, i) => pair(i + 1, `w${i}`, `v${i}`)));
    await openEditor();
    while (shownPairs().length < count) {
      const before = shownPairs().length;
      fireEvent.click(mainButton("Load more pairs"));
      await waitFor(() => expect(shownPairs().length).toBeGreaterThan(before));
    }
    fireEvent.click(mainButton("Select multiple"));
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Select" })).toHaveLength(count));
    for (const select of screen.getAllByRole("button", { name: "Select" })) fireEvent.click(select);
    fireEvent.click(await screen.findByRole("button", { name: `Delete (${count})` }));
    fireEvent.click(await screen.findByText("Delete", { selector: "button" }));
  }

  it("sends them 50 at a time", async () => {
    await selectAll(60);
    await waitFor(() => expect(db.rows("word-pairs")).toHaveLength(0));
    expect(db.requests("delete").map((request) => request.ids.length)).toEqual([50, 10]);
  });

  it("brings back only the pairs that weren't deleted when it breaks off", async () => {
    const started = selectAll(60);
    db.failNext("word-pairs", "delete", 1); // after the reset at the start of selectAll
    await started;
    await waitFor(() => expect(db.rows("word-pairs")).toHaveLength(10));
    await waitFor(() => expect(shownPairs()).toHaveLength(10));
    expect(shownPairs()[0]).toBe("10 w9/v9");
  });
});

describe("pair numbers", () => {
  it("count imported pairs", async () => {
    await openEditor();
    const file = new File(["sun,sol\nmoon,luna"], "words.csv");
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
    await waitFor(() => expect(screen.queryByText("Success! Imported 2 pairs.")).not.toBeNull());
    expect(shownPairs()).toEqual(["4 Sun/Sol", "3 Moon/Luna", "2 Dog/Perro", "1 Cat/Gato"]);
  });

  it("start again from the first page after an import of more than a page", async () => {
    await openEditor();
    importFile(40);
    await waitFor(() => expect(screen.queryByText("Success! Imported 40 pairs.")).not.toBeNull());
    await waitFor(() => expect(shownPairs()).toHaveLength(30));
    expect(shownPairs()[0]).toBe("42 W0/V0");
    expect(shownPairs().at(-1)).toBe("13 W29/V29");
    fireEvent.click(mainButton("Load more pairs"));
    await waitFor(() => expect(shownPairs()).toHaveLength(42));
    expect(shownPairs().slice(-3)).toEqual(["3 W39/V39", "2 Dog/Perro", "1 Cat/Gato"]);
  });

  it("go down by one when a pair is deleted, also when Confirm is clicked twice", async () => {
    await openEditor();
    const dog = rowOf("Dog");
    press(dog, "Delete");
    const confirm = await within(dog).findByRole("button", { name: "Confirm delete" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(db.rows("word-pairs")).toHaveLength(1));
    await waitFor(() => expect(shownPairs()).toEqual(["1 Cat/Gato"]));
  });

  it("stay the same when deleting a pair fails", async () => {
    await openEditor();
    db.failNext("word-pairs", "delete");
    press(rowOf("Cat"), "Delete");
    fireEvent.click(await within(rowOf("Cat")).findByRole("button", { name: "Confirm delete" }));
    await waitFor(() => expect(screen.queryAllByText(/Failed to delete pair/)).toHaveLength(1));
    expect(shownPairs()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]);

    // It can be deleted again afterwards.
    press(rowOf("Cat"), "Delete");
    fireEvent.click(await within(rowOf("Cat")).findByRole("button", { name: "Confirm delete" }));
    await waitFor(() => expect(shownPairs()).toEqual(["1 Dog/Perro"]));
  });
});

describe("when a delete fails", () => {
  const HOUSE = pair(3, "House", "Casa");
  const ALL = ["3 House/Casa", "2 Dog/Perro", "1 Cat/Gato"];
  const confirmDelete = async (word1: string) => {
    press(rowOf(word1), "Delete");
    fireEvent.click(await within(rowOf(word1)).findByRole("button", { name: "Confirm delete" }));
  };
  beforeEach(() => db.reset([CAT, DOG, HOUSE]));

  it.each(["House", "Dog", "Cat"])("the pair comes back in its old place (%s)", async (word1) => {
    await openEditor();
    db.failNext("word-pairs", "delete");
    await confirmDelete(word1);
    await waitFor(() => expect(screen.queryAllByText(/Failed to delete pair/)).toHaveLength(1));
    expect(shownPairs()).toEqual(ALL);
  });

  it("several selected pairs come back in their old places", async () => {
    await openEditor();
    fireEvent.click(mainButton("Select multiple"));
    for (const word1 of ["House", "Dog"]) {
      fireEvent.click(await within(rowOf(word1)).findByRole("button", { name: "Select" }));
    }
    fireEvent.click(await screen.findByRole("button", { name: "Delete (2)" }));
    db.failNext("word-pairs", "delete");
    fireEvent.click(await screen.findByText("Delete", { selector: "button" }));
    await screen.findByRole("button", { name: "Select multiple" }); // selecting ends once the request has answered
    expect(shownPairs()).toEqual(ALL);
    expect(db.rows("word-pairs")).toHaveLength(3);
  });

  it("a pair deleted from the search results isn't added to a main list that hadn't loaded it yet", async () => {
    // 31 pairs: the oldest is on the second page.
    db.reset([pair(1, "Oldest", "Viejo"), ...Array.from({ length: 30 }, (_, i) => pair(i + 2, `w${i}`, `v${i}`))]);
    await openEditor();
    await search("oldest", ["1 Oldest/Viejo"]);
    db.failNext("word-pairs", "delete");
    await confirmDelete("Oldest");
    await waitFor(() => expect(screen.queryAllByText(/Failed to delete pair/)).toHaveLength(1));
    expect(shownPairs()).toEqual(["1 Oldest/Viejo"]);

    fireEvent.change(document.querySelector("#search-input")!, { target: { value: "" } });
    await waitFor(() => expect(shownPairs().length).toBeGreaterThan(1), { timeout: 3000 });
    expect(shownPairs()).toHaveLength(30);
    fireEvent.click(mainButton("Load more pairs"));
    await waitFor(() => expect(shownPairs()).toHaveLength(31));
    expect(shownPairs().filter((shown) => shown.includes("Oldest"))).toEqual(["1 Oldest/Viejo"]);
  });
});

describe("confirming a new one twice quickly", () => {
  it("adds one pair", async () => {
    await openEditor();
    const row = await startNewPair("Sun", "Sol");
    const word2 = row.querySelector('input[id^="word2-"]')!;
    fireEvent.keyDown(word2, { key: "Enter" });
    fireEvent.keyDown(word2, { key: "Enter" });
    await waitFor(() => expect(isEditing(rowOf("Sun"))).toBe(false));
    await pause(100);
    expect(db.rows("word-pairs").filter((r) => r.word1 === "Sun")).toHaveLength(1);
    expect(shownPairs()).toEqual(["3 Sun/Sol", "2 Dog/Perro", "1 Cat/Gato"]);
  });

  it("adds one tag, without an error", async () => {
    await openEditor();
    await openTags();
    fireEvent.click(mainButton("Add tag"));
    await waitFor(() => expect(shownTags()).toContain(""));
    typeTag(tagRowOf(""), "Food");
    const input = within(tagRowOf("Food")).getByPlaceholderText("Tag names must be unique");
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(isEditing(tagRowOf("Food"))).toBe(false));
    await pause(100);
    expect(db.rows("tags").map((r) => r.name)).toEqual(["Verbs", "Food"]);
    expect(screen.queryByText(/Failed to add new tag/)).toBeNull();
  });
});

describe("a pair added in this session, changed from the search results", () => {
  async function addSunAndFindIt() {
    await openEditor();
    press(await startNewPair("Sun", "Sol"), "Confirm edit");
    await waitFor(() => expect(db.rows("word-pairs")).toHaveLength(3));
    await waitFor(() => expect(shownPairs()).toEqual(["3 Sun/Sol", "2 Dog/Perro", "1 Cat/Gato"]));
    await search("sun", ["1 Sun/Sol"]);
  }

  it("keeps the edit when the search is cleared", async () => {
    await addSunAndFindIt();
    press(rowOf("Sun"), "Edit");
    await waitFor(() => expect(isEditing(rowOf("Sun"))).toBe(true));
    type(rowOf("Sun"), "word2", "Soleil");
    press(rowOf("Sun"), "Confirm edit");
    await waitFor(() => expect(db.rows("word-pairs").at(-1)!.word2).toBe("Soleil"));
    await search("", ["3 Sun/Soleil", "2 Dog/Perro", "1 Cat/Gato"]);
  });

  it("stays deleted when the search is cleared", async () => {
    await addSunAndFindIt();
    press(rowOf("Sun"), "Delete");
    fireEvent.click(await within(rowOf("Sun")).findByRole("button", { name: "Confirm delete" }));
    await waitFor(() => expect(db.rows("word-pairs")).toHaveLength(2));
    await search("", ["2 Dog/Perro", "1 Cat/Gato"]);
  });
});

describe("when saving a pair fails", () => {
  it("a new pair stays open with its words, and saves once on the next try", async () => {
    await openEditor();
    db.failNext("word-pairs", "insert");
    press(await startNewPair("Sun", "Sol"), "Confirm edit");
    await waitFor(() => expect(screen.queryAllByText(/Failed to add new pair/)).toHaveLength(1));
    expect(shownPairs()[0]).toBe("3 Sun/Sol");
    expect(isEditing(rowOf("Sun"))).toBe(true);

    press(rowOf("Sun"), "Confirm edit");
    await waitFor(() => expect(isEditing(rowOf("Sun"))).toBe(false));
    expect(db.rows("word-pairs").filter((row) => row.word1 === "Sun")).toHaveLength(1);
    expect(shownPairs()).toEqual(["3 Sun/Sol", "2 Dog/Perro", "1 Cat/Gato"]);
    expect(screen.queryByText(/Failed to add new pair/)).toBeNull();
    expect(mainButton("Add word pair").disabled).toBe(false);
  });

  it("a new pair can be cancelled afterwards", async () => {
    await openEditor();
    db.failNext("word-pairs", "insert");
    press(await startNewPair("Sun", "Sol"), "Confirm edit");
    await waitFor(() => expect(screen.queryAllByText(/Failed to add new pair/)).toHaveLength(1));
    press(rowOf("Sun"), "Cancel edit");
    await waitFor(() => expect(shownPairs()).toEqual(["2 Dog/Perro", "1 Cat/Gato"]));
    expect(mainButton("Add word pair").disabled).toBe(false);
  });

  async function editDogAndFail(next: () => void) {
    await openEditor();
    press(rowOf("Dog"), "Edit");
    await waitFor(() => expect(isEditing(rowOf("Dog"))).toBe(true));
    type(rowOf("Dog"), "word2", "Chien");
    db.failNext("word-pairs", "update");
    next();
    await waitFor(() => expect(screen.queryAllByText(/Failed to update pair/)).toHaveLength(1));
    expect(isEditing(rowOf("Dog"))).toBe(true);
    expect(shownPairs()).toEqual(["2 Dog/Chien", "1 Cat/Gato"]);
  }

  it("an edited pair stays open with its words", () => editDogAndFail(() => press(rowOf("Dog"), "Confirm edit")));

  it("editing another pair doesn't drop the first one's words", async () => {
    await editDogAndFail(() => press(rowOf("Cat"), "Edit"));
    expect(isEditing(rowOf("Cat"))).toBe(false);
  });

  it("adding a pair doesn't drop them either", () => editDogAndFail(() => fireEvent.click(mainButton("Add word pair"))));

  it("nor does starting to delete another pair", () => editDogAndFail(() => press(rowOf("Cat"), "Delete")));
});

describe("leaving an open edit (the save works)", () => {
  async function editDog(word2: string) {
    await openEditor();
    press(rowOf("Dog"), "Edit");
    await waitFor(() => expect(isEditing(rowOf("Dog"))).toBe(true));
    type(rowOf("Dog"), "word2", word2);
  }

  it("editing another pair saves the first and opens the second", async () => {
    await editDog("Chien");
    press(rowOf("Cat"), "Edit");
    await waitFor(() => expect(isEditing(rowOf("Cat"))).toBe(true));
    expect(shownPairs()).toEqual(["2 Dog/Chien", "1 Cat/Gato"]);
    expect(isEditing(rowOf("Dog"))).toBe(false);
  });

  it("starting to delete another pair saves the first and asks about the second", async () => {
    await editDog("Chien");
    press(rowOf("Cat"), "Delete");
    expect(await within(rowOf("Cat")).findByRole("button", { name: "Confirm delete" })).toBeTruthy();
    await waitFor(() => expect(shownPairs()).toEqual(["2 Dog/Chien", "1 Cat/Gato"]));
    await waitFor(() => expect(isEditing(rowOf("Dog"))).toBe(false));
  });

  it("a pair can be deleted while it's being edited, even with an empty word", async () => {
    await editDog("");
    press(rowOf("Dog"), "Delete");
    fireEvent.click(await within(rowOf("Dog")).findByRole("button", { name: "Confirm delete" }));
    await waitFor(() => expect(shownPairs()).toEqual(["1 Cat/Gato"]));
    expect(db.rows("word-pairs")).toHaveLength(1);
  });
});

describe("when saving a tag fails", () => {
  async function addTag(name: string) {
    fireEvent.click(mainButton("Add tag"));
    await waitFor(() => expect(shownTags()).toContain(""));
    typeTag(tagRowOf(""), name);
    press(tagRowOf(name), "Confirm edit");
  }

  it("a new tag stays open with its name, and saves on the next try", async () => {
    await openEditor();
    await openTags();
    db.failNext("tags", "insert");
    await addTag("Food");
    await waitFor(() => expect(screen.queryByText(/Failed to add new tag/)).not.toBeNull());
    expect(shownTags()).toEqual(["Food", "Verbs"]);
    expect(isEditing(tagRowOf("Food"))).toBe(true);

    press(tagRowOf("Food"), "Confirm edit");
    await waitFor(() => expect(isEditing(tagRowOf("Food"))).toBe(false));
    expect(db.rows("tags").map((row) => row.name)).toEqual(["Verbs", "Food"]);
  });

  it("a new tag can be deleted afterwards", async () => {
    await openEditor();
    await openTags();
    db.failNext("tags", "insert");
    await addTag("Food");
    await waitFor(() => expect(screen.queryByText(/Failed to add new tag/)).not.toBeNull());
    press(tagRowOf("Food"), "Delete");
    await waitFor(() => expect(shownTags()).toEqual(["Verbs"]));
    expect(mainButton("Add tag").disabled).toBe(false);
  });

  it("a renamed tag stays open with its new name", async () => {
    await openEditor();
    await openTags();
    press(tagRowOf("Verbs"), "Edit");
    await waitFor(() => expect(isEditing(tagRowOf("Verbs"))).toBe(true));
    typeTag(tagRowOf("Verbs"), "Nouns");
    db.failNext("tags", "update");
    press(tagRowOf("Nouns"), "Confirm edit");
    await waitFor(() => expect(screen.queryByText(/Failed to update tag/)).not.toBeNull());
    expect(shownTags()).toEqual(["Nouns"]);
    expect(isEditing(tagRowOf("Nouns"))).toBe(true);
  });

  it("an empty tag left behind by switching sections can be deleted", async () => {
    await openEditor();
    await openTags();
    fireEvent.click(mainButton("Add tag"));
    await waitFor(() => expect(shownTags()).toEqual(["", "Verbs"]));
    await openSection("Words");
    await openTags();
    press(tagRowOf(""), "Delete");
    fireEvent.click(await within(tagRowOf("")).findByRole("button", { name: "Confirm delete" }));
    await pause(500); // a failed delete used to bring it back after 300ms
    expect(shownTags()).toEqual(["Verbs"]);
  });
});
