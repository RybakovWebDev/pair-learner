// @vitest-environment jsdom
//
// The Account page: changing the email and the password, signing out and deleting the account. Auth is mocked, so nothing
// here reaches a real account.
import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { db, auth, rpc, router, context } = await vi.hoisted(async () => {
  const { createFakeDatabase } = await import("./fakeDatabase");
  return {
    db: createFakeDatabase(),
    auth: { updateUser: vi.fn(), signOut: vi.fn() },
    rpc: vi.fn(),
    router: { replace: vi.fn(), push: vi.fn() },
    context: { user: null as any, setUser: vi.fn() },
  };
});
vi.mock("@/utils/supabase/client", () => ({ supabase: { ...db.client, auth, rpc } }));
vi.mock("@/contexts/UserContext", () => ({
  useUserContext: () => ({ user: context.user, loading: false, setUser: context.setUser }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import AccountSettings from "@/components/AccountSettings";
import { clearLocalLibrary, localCounts } from "@/data/localLibrary";
import AccountDeletedNotice from "@/components/Welcome/AccountDeletedNotice";

const USER = { id: "u", email: "me@example.com", identities: [{ provider: "email" }] };
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const click = (name: string) => fireEvent.click(button(name));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

async function open(user: object = USER) {
  context.user = user;
  render(<AccountSettings />);
  await waitFor(() => expect(button("Delete all word pairs").disabled).toBe(false));
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.updateUser.mockResolvedValue({ data: { user: USER }, error: null });
  auth.signOut.mockResolvedValue({ error: null });
  rpc.mockResolvedValue({ error: null });
  db.reset([{ id: "p", user_id: "u", tag_ids: [] }], [{ id: "t", user_id: "u" }]);
  sessionStorage.clear();
  window.history.replaceState(null, "", "/account");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// As in the app (18 December): the first card has its header above it like the others, so the page reads the same with
// and without an account ("Local only" there).
describe("the first card", () => {
  it("has the header \"Signed in\" above it", async () => {
    await open();
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(["Signed in", "Backup", "Delete data"]);
    const section = screen.getByRole("heading", { level: 2, name: "Signed in" }).closest("section")!;
    expect(within(section).getByLabelText("Email")).toBeTruthy();
    expect(within(section).getByRole("button", { name: "Sign out" })).toBeTruthy();
  });
});

// An empty library has nothing to export: the button is off, like the delete buttons with nothing to delete (owner,
// 2026-12-19). Until the counts are known it works, as they do.
describe("Export library", () => {
  it("is off for a library with no pairs and no tags", async () => {
    db.reset([], []);
    context.user = USER;
    render(<AccountSettings />);
    await waitFor(() => expect(button("Export library").disabled).toBe(true));
    expect(button("Import library").disabled).toBe(false);
  });

  it("is on with pairs, and with tags alone", async () => {
    await open();
    expect(button("Export library").disabled).toBe(false);
    cleanup();
    db.reset([], [{ id: "t", user_id: "u" }]);
    render(<AccountSettings />);
    await waitFor(() => expect(button("Delete all word pairs").disabled).toBe(true));
    expect(button("Export library").disabled).toBe(false);
  });

  it("goes off once everything is deleted", async () => {
    await open();
    for (const name of ["Delete all word pairs", "Delete all tags"]) {
      click(name);
      fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete all" }));
      await waitFor(() => expect(button(name).disabled).toBe(true));
    }
    await waitFor(() => expect(button("Export library").disabled).toBe(true));
  });
});

describe("email", () => {
  it("is changed on its own, and says where the link was sent", async () => {
    await open();
    click("Change email");
    type("Email", " new@example.com ");
    click("Save");
    await screen.findByText("Please check new@example.com for a confirmation link.");
    expect(auth.updateUser.mock.calls).toEqual([[{ email: "new@example.com" }]]);
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("me@example.com"); // until it's confirmed
  });

  it("sends nothing when it's the same, or after Cancel", async () => {
    await open();
    click("Change email");
    click("Save");
    await screen.findByText("No changes made.");
    click("Change email");
    type("Email", "other@example.com");
    click("Cancel");
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("me@example.com");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("keeps what was typed when it fails", async () => {
    auth.updateUser.mockResolvedValue({ data: {}, error: { message: "Email address is invalid" } });
    await open();
    click("Change email");
    type("Email", "new@example.com");
    click("Save");
    await screen.findByText("Email address is invalid");
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("new@example.com");
  });
});

describe("password", () => {
  it("is changed on its own", async () => {
    await open();
    click("Change password");
    type("New password", "correct horse");
    click("Save");
    await screen.findByText("Your password has been changed.");
    expect(auth.updateUser.mock.calls).toEqual([[{ password: "correct horse" }]]);
  });

  it("opens by itself from a password reset link", async () => {
    window.history.replaceState(null, "", "/account?reset=true");
    await open();
    expect(screen.getByText("Please set your new password")).toBeTruthy();
    expect(screen.getByLabelText("New password")).toBeTruthy();
  });

  it("opening it closes the email without saving", async () => {
    await open();
    click("Change email");
    type("Email", "new@example.com");
    click("Change password");
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("me@example.com");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
});

describe("signing out", () => {
  it("asks first", async () => {
    await open();
    click("Sign out");
    click("Cancel");
    expect(auth.signOut).not.toHaveBeenCalled();
    click("Sign out");
    click("Leave nothing in this browser");
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/"));
    expect(auth.signOut).toHaveBeenCalledTimes(1);
    expect(context.setUser).toHaveBeenCalledWith(null);
  });
});

describe("signing out and keeping a copy", () => {
  it("puts the account's words in this browser first, then goes on without an account", async () => {
    await clearLocalLibrary();
    await open();
    click("Sign out");
    click("Keep words in this browser");
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/learn"));
    expect(auth.signOut).toHaveBeenCalledTimes(1);
    expect(await localCounts()).toEqual({ pairs: 1, tags: 1 });
  });

  it("leaves nothing in this browser when signing out fails", async () => {
    await clearLocalLibrary();
    auth.signOut.mockResolvedValue({ error: { message: "Failed to fetch" } });
    await open();
    click("Sign out");
    click("Keep words in this browser");
    await screen.findByText("You couldn't be signed out. Please check your connection and try again.");
    expect(await localCounts()).toEqual({ pairs: 0, tags: 0 });
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe("signing out without a connection", () => {
  it("says so instead of only looking signed out", async () => {
    auth.signOut.mockResolvedValue({ error: { message: "Failed to fetch" } });
    await open();
    click("Sign out");
    click("Leave nothing in this browser");
    await screen.findByText("You couldn't be signed out. Please check your connection and try again.");
    expect(context.setUser).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe("deleting the account", () => {
  const dialog = () => screen.findByRole("alertdialog");

  it("does nothing on Cancel or Escape", async () => {
    await open();
    click("Delete my account");
    fireEvent.click(within(await dialog()).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    click("Delete my account");
    fireEvent.keyDown(await dialog(), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(rpc).not.toHaveBeenCalled();
  });

  it("deletes it, signs out here, and the home page says so", async () => {
    await open();
    click("Delete my account");
    expect((await dialog()).textContent).not.toContain("Sign in with Apple");
    click("Delete account");
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/"));
    expect(rpc.mock.calls).toEqual([["delete_own_account"]]);
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });

    cleanup();
    render(<AccountDeletedNotice />);
    expect(screen.getByText("Your account has been deleted.")).toBeTruthy();
    cleanup(); // also without closing it
    render(<AccountDeletedNotice />);
    expect(screen.queryByText("Your account has been deleted.")).toBeNull();
  });

  it("keeps the session and says so when it fails", async () => {
    rpc.mockResolvedValue({ error: { message: "nope" } });
    await open();
    click("Delete my account");
    await dialog();
    click("Delete account");
    await screen.findByText("Your account couldn't be deleted. Please try again.");
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it("explains how to disconnect Apple for an account that uses it", async () => {
    await open({ ...USER, identities: [{ provider: "apple" }] });
    click("Delete my account");
    expect((await dialog()).textContent).toContain("then Sign in with Apple");
  });
});
