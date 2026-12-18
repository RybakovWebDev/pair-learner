// Browser APIs jsdom doesn't provide but the board components use.
if (typeof window !== "undefined") {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;

  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// Finish every framer-motion animation instantly. Fake timers don't drive framer's animation clock, so exit animations
// (e.g. the old board fading out before a re-deal) would otherwise never complete. The game's own setTimeout-based
// timings are unaffected.
import { MotionGlobalConfig } from "framer-motion";
MotionGlobalConfig.skipAnimations = true;

// The pages take their library from LibraryContext. The tests say who is signed in by mocking UserContext, so the
// library here is that user's account (the same object for the same user, as the real context keeps it).
import { vi } from "vitest";
vi.mock("@/contexts/LibraryContext", async () => {
  const { useUserContext } = await import("@/contexts/UserContext");
  const { cloudLibrary } = await import("@/data/library");
  const libraries = new Map<string, ReturnType<typeof cloudLibrary>>();
  return {
    useLibrary: () => {
      const { user, loading } = useUserContext();
      if (user && !libraries.has(user.id)) libraries.set(user.id, cloudLibrary(user.id));
      return {
        library: user ? libraries.get(user.id)! : null,
        mode: user ? "cloud" : null,
        loading,
        startLocal: () => {},
        setLocal: () => {},
        isPreview: false,
        setPreview: () => {},
        question: null,
        answer: async () => {},
      };
    },
    LibraryProvider: ({ children }: { children: unknown }) => children,
  };
});
