"use client";
import { createContext, ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import styles from "./Tour.module.css";

import { useLibrary } from "@/contexts/LibraryContext";
import { useI18n } from "@/i18n/I18n";
import { usePathname, useRouter } from "@/i18n/navigation";
import { msg } from "@/i18n/translate";
import { IMPORT_KEY, PACKS_KEY } from "../Starter/wordsTools";
import { readPersisted } from "@/hooks/usePersistentState";
import { grouped, MAX_PAIRS } from "@/utils/fileUtils";

// The guided tour of the pages, as in the app (`Shell/Tour.swift`): shown once after "Start without an account" or
// signing in, and again from Settings. It walks through the real pages: each is introduced with its tab highlighted,
// then its parts one by one. Everything else is dimmed, what a step points at has a softly pulsing ring, and a card
// says what it is. The page can't be used meanwhile: the card's buttons are the way on. The texts are the app's.

type Target =
  | "homeDemo"
  | "learnStart"
  | "learnBoard"
  | "learnOptions"
  | "wordsAdd"
  | "wordsImport"
  | "wordsSections"
  | "accountMode"
  | "settingsReplay";

interface Step {
  /** The page it shows. */
  path: "/" | "/learn" | "/edit" | "/account" | "/settings";
  /** Introduces the page itself: the highlight is on its tab. */
  introducesPage?: boolean;
  /** The last step: confetti goes up behind the card. */
  celebrates?: boolean;
  /** Highlighted together, as one area. */
  targets?: Target[];
  title: string;
  text: string;
  vars?: Record<string, string>;
}

/** Remembers that the tour was finished or skipped, so it doesn't start by itself again (the app's key). */
const SEEN_KEY = "pl-tour-seen";

/** Starter packs and importing, as Settings > Word Editor shows them on the Words page (the app's `Tour.wordsTools`). */
function wordsTools(): Step {
  const packs = readPersisted(PACKS_KEY, true);
  const lists = readPersisted(IMPORT_KEY, true);
  const step = { path: "/edit", targets: ["wordsImport"] } as const;
  if (packs && lists) {
    return {
      ...step,
      targets: [...step.targets],
      title: msg("Starter packs and lists"),
      text: msg(
        "Try 200 everyday words in 12 languages and add the ones you like, or paste a list or import a CSV or Excel file. “How this page works” also explains Duolingo.",
      ),
    };
  }
  if (packs) {
    return {
      ...step,
      targets: [...step.targets],
      title: msg("Starter packs"),
      text: msg("Try 200 everyday words in 12 languages without saving, and add the ones you like."),
    };
  }
  if (lists) {
    return {
      ...step,
      targets: [...step.targets],
      title: msg("Bring a whole list"),
      text: msg(
        "Import up to {number} pairs from a CSV or Excel file. “How this page works” explains the format, and how to bring your words from Duolingo.",
      ),
      vars: { number: grouped(MAX_PAIRS) },
    };
  }
  return {
    ...step,
    targets: [...step.targets],
    title: msg("How this page works"),
    text: msg("Help with adding, tags and importing. Starter packs and importing are hidden here: turn them on in Settings, under Word Editor."),
  };
}

function steps(withDemo: boolean, signedIn: boolean): Step[] {
  const opening: Step[] = withDemo
    ? [
        {
          path: "/",
          targets: ["homeDemo"],
          title: msg("Welcome to Pair Learner"),
          text: msg("You learn words or anything you want by matching pairs. This demo lets you try it with emojis after the tour."),
        },
        {
          path: "/learn",
          introducesPage: true,
          title: msg("This is the Learn page"),
          text: msg("Here you play with your own word pairs, once you have added some."),
        },
      ]
    : [
        {
          path: "/learn",
          introducesPage: true,
          title: msg("Welcome to Pair Learner"),
          text: msg(
            "A quick tour of the four pages. This is the Learn page, where you play: you learn words or anything you want by matching pairs.",
          ),
        },
      ];
  return [
    ...opening,
    {
      path: "/learn",
      targets: ["learnStart", "learnBoard"],
      title: msg("Play a round"),
      text: msg("Once you have five word pairs, press Start and tap a word and its match. No words yet? Start with a starter pack."),
    },
    {
      path: "/learn",
      targets: ["learnOptions"],
      title: msg("Shape each round"),
      text: msg("Choose how many rows you see and how long a round lasts. With tags, you can also play only the words you pick."),
    },
    {
      path: "/edit",
      introducesPage: true,
      title: msg("This is the Words page"),
      text: msg("Your library lives here: every word pair and tag you add."),
    },
    {
      path: "/edit",
      targets: ["wordsAdd"],
      title: msg("Add your own pairs"),
      text: msg("Pair anything you want to connect, in any language. There’s no save button: changes are kept as you go."),
    },
    wordsTools(),
    {
      path: "/edit",
      targets: ["wordsSections"],
      title: msg("Organise with tags"),
      text: msg("Here, under Tags, you make tags such as Spanish or Food. Then tick them on your pairs under Words."),
    },
    {
      path: "/account",
      introducesPage: true,
      title: msg("This is the Account page"),
      text: msg("It shows where your data is kept: in this browser only, or synced with an account. You can also back it up or delete it here."),
    },
    signedIn
      ? {
          path: "/account",
          targets: ["accountMode"],
          title: msg("Your account"),
          text: msg("Change your email or password here, or sign out. Your words are saved to the cloud, for this website and the apps, across any device."),
        }
      : {
          path: "/account",
          targets: ["accountMode"],
          title: msg("With or without an account"),
          text: msg("Everything works in this browser alone. Sign in if you want your words saved to the cloud, for this website and the apps, across any device."),
        },
    {
      path: "/settings",
      introducesPage: true,
      title: msg("This is the Settings page"),
      text: msg("Theme, language and game options such as endless mode."),
    },
    {
      path: "/settings",
      celebrates: true,
      targets: ["settingsReplay"],
      title: msg("That’s the tour!"),
      text: msg("You can replay it here whenever you like. Now add some words and start learning!"),
    },
  ];
}

interface TourValue {
  isActive: boolean;
  /** Starts the tour. `withDemo` begins on the home page with the demo (after "Start without an account"). */
  start: (options?: { withDemo?: boolean; returnTo?: string }) => void;
  /** Starts it only if it was never finished or skipped. Says whether it did. */
  startIfNew: (options?: { withDemo?: boolean; returnTo?: string }) => boolean;
}

const TourContext = createContext<TourValue>({ isActive: false, start: () => {}, startIfNew: () => false });
export const useTour = () => useContext(TourContext);

const wasSeen = () => {
  try {
    return localStorage.getItem(SEEN_KEY) === "true";
  } catch {
    return true;
  }
};

export function TourProvider({ children }: { children: ReactNode }) {
  const { mode, loading, isPreview, setPreview } = useLibrary();
  const [run, setRun] = useState<{ steps: Step[]; index: number; forward: boolean; returnTo: string } | null>(null);

  const start = useCallback(
    ({ withDemo = false, returnTo = "/learn" }: { withDemo?: boolean; returnTo?: string } = {}) => {
      // Asked for on the home page before a way of using the site was chosen: the pages show with this browser's own
      // library for as long as the tour runs (the app's `startTourFromHome`).
      if (!loading && mode === null) setPreview(true);
      setRun({ steps: steps(withDemo, mode === "cloud"), index: 0, forward: true, returnTo });
    },
    [mode, loading, setPreview],
  );
  const startIfNew = useCallback(
    (options?: { withDemo?: boolean; returnTo?: string }) => {
      if (wasSeen()) return false;
      start(options);
      return true;
    },
    [start],
  );

  // Signing in during a visit starts it once, after the question about the browser's words (as the app, after sign-in).
  const settled = loading ? null : mode;
  const previous = useRef<typeof mode | "unknown">("unknown");
  useEffect(() => {
    if (settled === null && loading) return;
    const before = previous.current;
    previous.current = settled;
    if (before === null && settled === "cloud") startIfNew();
  }, [settled, loading, startIfNew]);

  // Those pages go again when the tour ends, however it ends.
  useEffect(() => {
    if (!run && isPreview) setPreview(false);
  }, [run, isPreview, setPreview]);

  // Without pages (signed out, say), there's nothing to show.
  const isShown = !!run && (loading || mode !== null);

  const value = useMemo(() => ({ isActive: !!run, start, startIfNew }), [run, start, startIfNew]);

  return (
    <TourContext.Provider value={value}>
      {children}
      {isShown && <TourOverlay run={run} setRun={setRun} />}
    </TourContext.Provider>
  );
}

type Run = { steps: Step[]; index: number; forward: boolean; returnTo: string };
type Rect = { top: number; left: number; width: number; height: number };

const PADDING = 6;
const MARGIN = 12;

/** The highlight's place, size and corners. */
type Goal = { x: number; y: number; w: number; h: number; r: number };
type Glide = { at: Goal; speed: Goal };
const KEYS = ["x", "y", "w", "h", "r"] as const;
/** The app's `plMove`: a spring of 0.3 s with a bounce of 0.15 (stiffness (2π / 0.3)², damping 2 × 0.85 × 2π / 0.3). */
const SPRING = { stiffness: 438.6, damping: 35.6 };

const unite = (rects: DOMRect[]): Rect | null => {
  const shown = rects.filter((r) => r.width > 0 && r.height > 0);
  if (!shown.length) return null;
  const top = Math.min(...shown.map((r) => r.top));
  const left = Math.min(...shown.map((r) => r.left));
  const bottom = Math.max(...shown.map((r) => r.bottom));
  const right = Math.max(...shown.map((r) => r.right));
  return { top, left, width: right - left, height: bottom - top };
};

const same = (a: Rect | null, b: Rect | null) =>
  a === b ||
  (!!a &&
    !!b &&
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5);

function TourOverlay({ run, setRun }: { run: Run; setRun: (run: Run | null) => void }) {
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const step = run.steps[run.index];
  const isLast = run.index === run.steps.length - 1;
  const cardRef = useRef<HTMLDivElement>(null);
  const holeRef = useRef<HTMLDivElement>(null);
  /** Where the highlight is right now, and how fast it's moving: it lives through the steps. */
  const glide = useRef<Glide | null>(null);

  const finish = useCallback(() => {
    try {
      localStorage.setItem(SEEN_KEY, "true");
    } catch {}
    setRun(null);
    router.push(run.returnTo);
  }, [router, run.returnTo, setRun]);
  const go = (forward: boolean) => {
    if (forward && isLast) return finish();
    const index = run.index + (forward ? 1 : -1);
    if (index < 0) return;
    setRun({ ...run, index, forward });
  };

  // To the step's page; room below the page's end to bring its last parts up above the card.
  useEffect(() => {
    if (pathname !== step.path) router.push(step.path);
  }, [pathname, step.path, router]);
  useLayoutEffect(() => {
    document.documentElement.setAttribute("data-touring", "");
    return () => document.documentElement.removeAttribute("data-touring");
  }, []);

  // Where the step's targets are, every frame: pages load, scroll and change size under the tour, and the highlight
  // follows on a spring (the app's `plMove`), written straight to the element. A spring takes a goal that moves in its
  // stride; restarting a CSS transition for every change made the highlight crawl, and it used to wait at the last
  // step's place while the next page loaded.
  // - A step that introduces a page points at its tab, which is always there: the highlight leaves at once.
  // - A step on the page that's already shown is placed at once: the page jumps to bring the target above the card.
  // - A step on another page (going back) has nothing to point at until that page has loaded and held still for a
  //   moment: until then there's no highlight, as in the app.
  const placedFor = useRef<number | null>(null);
  /** Whether this visit to the step had to change the page. For this visit only: a step reached once by going back from
   * another page is on the page already when it's reached again from the step before it. */
  const visit = useRef({ index: -1, travelled: false });
  useEffect(() => {
    if (visit.current.index !== run.index) visit.current = { index: run.index, travelled: false };
    if (pathname !== step.path) visit.current.travelled = true;
    const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let last: Rect | null = null;
    let stillSince = 0;
    let before = 0;
    let arrived = -Infinity;

    const targetNow = () =>
      unite(
        (step.targets ?? [])
          .flatMap((name) => [...document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)])
          .map((el) => el.getBoundingClientRect()),
      );

    const goalNow = (now: number): Goal | null => {
      const card = cardRef.current?.getBoundingClientRect();
      if (step.introducesPage) {
        // The page starts at its top. For a moment more than once: the page before may have been scrolled, and the new
        // one's parts arrive one after another, which can leave it where the old one was.
        if (pathname === step.path) {
          if (placedFor.current !== run.index) {
            placedFor.current = run.index;
            arrived = now;
          }
          if (now - arrived < 600 && window.scrollY > 0) window.scrollTo({ top: 0, behavior: "instant" });
        }
        const tab = unite(
          [...document.querySelectorAll<HTMLElement>(`[data-tour-tab="${step.path}"]`)]
            .filter((el) => el.offsetParent)
            .map((el) => el.getBoundingClientRect()),
        );
        if (!tab) return null;
        const width = tab.width + 2 * PADDING;
        const height = tab.height + 2 * PADDING;
        return { x: tab.left - PADDING, y: tab.top - PADDING, w: width, h: height, r: Math.min(width, height) / 2 };
      }
      if (pathname !== step.path) return null;

      let target = targetNow();
      if (placedFor.current !== run.index) {
        if (visit.current.travelled) {
          if (!same(target, last)) {
            last = target;
            stillSince = now;
            return null;
          }
          // Still for 150 ms, or nothing to point at after a second: place it.
          if (now - stillSince < (target ? 150 : 1000)) return null;
        }
        placedFor.current = run.index;
        if (target && card) {
          const header = document.querySelector("header")?.getBoundingClientRect();
          const freeTop = Math.max(header && header.height > 0 ? header.bottom : 0, 0) + MARGIN + PADDING;
          const freeBottom = card.top - MARGIN - PADDING;
          const free = freeBottom - freeTop;
          const wantedTop = target.height <= free ? freeTop + (free - target.height) / 2 : freeTop;
          window.scrollTo({ top: window.scrollY + target.top - wantedTop, behavior: "instant" });
          target = targetNow(); // where the jump left it
        }
      }
      if (!target) return null;

      let next: Rect | null = {
        top: target.top - PADDING,
        left: target.left - PADDING,
        width: target.width + 2 * PADDING,
        height: target.height + 2 * PADDING,
      };
      // A target taller than the room above the card keeps its whole outline, as in the app (`hasRoom`): the rest runs on
      // behind the card, which is drawn over it, rather than the ring closing across the middle of a list. It shows only
      // when 40px of it is in the open, above the card or below it.
      if (card && next.top + next.height > card.top - MARGIN && next.top < card.bottom + MARGIN) {
        const inTheOpen = Math.max(card.top - MARGIN - next.top, next.top + next.height - (card.bottom + MARGIN));
        if (inTheOpen < 40) next = null;
      }
      // Its top in view, so the whole ring shows.
      if (next && next.top < 8) next = next.height + next.top - 8 >= 40 ? { ...next, height: next.height + next.top - 8, top: 8 } : null;
      if (next && (next.top + next.height < 0 || next.top > window.innerHeight)) next = null;
      // The corners of the cards it goes around, and never more than half of a low row.
      return next && { x: next.left, y: next.top, w: next.width, h: next.height, r: Math.min(26 + PADDING, next.width / 2, next.height / 2) };
    };

    const move = (now: number) => {
      frame = requestAnimationFrame(move);
      const el = holeRef.current;
      if (!el) return;
      const goal = goalNow(now);
      // Without a goal it closes in the middle of the screen, and opens from there (as the app's does).
      const to = goal ?? { x: window.innerWidth / 2, y: window.innerHeight / 2, w: 0, h: 0, r: 0 };
      const g = (glide.current ??= { at: { ...to }, speed: { x: 0, y: 0, w: 0, h: 0, r: 0 } });
      const seconds = Math.min((now - (before || now)) / 1000, 0.064);
      before = now;
      let moving = false;
      for (const key of KEYS) {
        if (isStill) {
          g.at[key] = to[key];
          g.speed[key] = 0;
          continue;
        }
        // In small steps of time, so a long frame can't throw it past its goal.
        for (let left = seconds; left > 0; left -= 1 / 240) {
          const dt = Math.min(left, 1 / 240);
          g.speed[key] += (SPRING.stiffness * (to[key] - g.at[key]) - SPRING.damping * g.speed[key]) * dt;
          g.at[key] += g.speed[key] * dt;
        }
        if (Math.abs(to[key] - g.at[key]) < 0.05 && Math.abs(g.speed[key]) < 1) {
          g.at[key] = to[key];
          g.speed[key] = 0;
        } else moving = true;
      }
      const { x, y } = g.at;
      const w = Math.max(0, g.at.w);
      const h = Math.max(0, g.at.h);
      const place = moving ? (n: number) => n.toFixed(2) : (n: number) => String(Math.round(n * 100) / 100);
      el.style.transform = `translate3d(${place(x)}px, ${place(y)}px, 0)`;
      el.style.width = `${place(w)}px`;
      el.style.height = `${place(h)}px`;
      el.style.borderRadius = `${place(Math.max(0, Math.min(g.at.r, w / 2, h / 2)))}px`;
      el.toggleAttribute("data-shown", !!goal);
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [pathname, step, run.index]);

  // Keys: arrows move, Escape skips.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(true);
      else if (e.key === "ArrowLeft") go(false);
      else if (e.key === "Escape") finish();
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  // The card's title is announced, and the focus stays on the card.
  useEffect(() => {
    cardRef.current?.querySelector<HTMLElement>("[data-next]")?.focus({ preventScroll: true });
  }, [run.index]);

  const vars = step.vars;

  return (
    <div className={styles.tour}>
      {/* Takes every touch: the tour explains, the buttons come after. */}
      <div className={styles.blocker} aria-hidden='true' />
      {/* Placed by the loop above, not by React: its attributes here never change. */}
      <div ref={holeRef} className={styles.hole} aria-hidden='true'>
        {/* The app's ring: a glow that breathes, a thin line, and a light going round it. */}
        <span className={styles.glow} />
        <span className={styles.light} />
      </div>
      {step.celebrates && <Confetti cardRef={cardRef} />}
      <div
        ref={cardRef}
        className={styles.card}
        role='dialog'
        aria-modal='true'
        aria-labelledby='tour-title'
        aria-describedby='tour-text'
      >
        <div className={styles.top}>
          <span className={styles.count} aria-label={t("Step {number} of {total}", { number: run.index + 1, total: run.steps.length })}>
            {t("{number} of {total}", { number: run.index + 1, total: run.steps.length })}
          </span>
          <button type='button' className={styles.skip} onClick={finish} hidden={isLast}>
            {t("Skip tour")}
          </button>
        </div>
        <div key={run.index} className={styles.words} data-from={run.forward ? "right" : "left"} aria-live='polite'>
          <h2 id='tour-title'>{t(step.title)}</h2>
          <p id='tour-text'>{t(step.text, vars)}</p>
        </div>
        <div className={styles.buttons}>
          <button type='button' onClick={() => go(false)} disabled={run.index === 0}>
            {t("Back")}
          </button>
          <button type='button' data-next data-on onClick={() => go(true)}>
            {isLast ? t("Done") : t("Next")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** How the app's confetti flies (`Confetti` in `Shell/Tour.swift`): thrown outwards, slowed by the air, then pulled down. */
const PAPER = { pieces: 110, seconds: 4.2, drag: 2.4, gravity: 260, wait: 0.45 };

/** A burst of paper from behind the last card: it flies out, slows in the air and falls off the screen. Drawn on a canvas
 * from the same formulas as the app's, piece by piece and frame by frame, so it moves the same way. */
function Confetti({ cardRef }: { cardRef: React.RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const card = cardRef.current?.getBoundingClientRect();
    const context = canvas?.getContext?.("2d");
    if (!canvas || !card || !context) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const theme = getComputedStyle(document.documentElement);
    const colour = (name: string, or: string) => theme.getPropertyValue(name).trim() || or;
    const colours = [colour("--color-ring", "#7cd1c9"), colour("--color-sparkles", "#f4c430"), "#ffffff", "rgb(255, 115, 153)", colour("--color-control", "#2a9d8f")];
    const between = (from: number, to: number) => from + Math.random() * (to - from);
    const pieces = Array.from({ length: PAPER.pieces }, () => ({
      angle: between(-Math.PI * 0.95, -Math.PI * 0.05),
      speed: between(350, 1050),
      spin: between(-9, 9),
      turn: between(0, 2 * Math.PI),
      width: between(6, 11),
      height: between(9, 16),
      colour: colours[Math.floor(Math.random() * colours.length)],
      delay: between(0, 0.12),
    }));

    const width = window.innerWidth;
    const height = window.innerHeight;
    const scale = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const origin = { x: card.left + card.width / 2, y: card.top + card.height / 2 };

    let frame = 0;
    let start: number | null = null;
    const draw = (now: number) => {
      // Only once the card has arrived: the paper comes out from behind it.
      start ??= now + PAPER.wait * 1000;
      const elapsed = (now - start) / 1000;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      if (elapsed >= PAPER.seconds) return;
      frame = requestAnimationFrame(draw);
      if (elapsed <= 0) return;
      for (const piece of pieces) {
        const time = elapsed - piece.delay;
        if (time <= 0) continue;
        const travelled = (piece.speed * (1 - Math.exp(-PAPER.drag * time))) / PAPER.drag;
        const x = origin.x + Math.cos(piece.angle) * travelled + Math.sin(time * 2 + piece.turn) * 10;
        const y = origin.y + Math.sin(piece.angle) * travelled + 0.5 * PAPER.gravity * time * time;
        if (y >= height + 40) continue;
        context.globalAlpha = Math.min(1, time * 12) * Math.min(1, Math.max(0, (PAPER.seconds - elapsed) / 0.6));
        context.setTransform(scale, 0, 0, scale, x * scale, y * scale);
        context.rotate(piece.turn + piece.spin * time);
        // Turning over in the air: the piece narrows and widens.
        const flip = Math.abs(Math.cos(time * 5 + piece.turn));
        const tall = Math.max(1.5, piece.height * flip);
        context.fillStyle = piece.colour;
        context.beginPath();
        if (context.roundRect) context.roundRect(-piece.width / 2, (-piece.height * flip) / 2, piece.width, tall, 1.5);
        else context.rect(-piece.width / 2, (-piece.height * flip) / 2, piece.width, tall);
        context.fill();
      }
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [cardRef]);
  return <canvas ref={ref} className={styles.confetti} aria-hidden='true' />;
}
