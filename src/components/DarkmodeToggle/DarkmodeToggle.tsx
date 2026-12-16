import { AnimatePresence, LazyMotion, m, useReducedMotion, Variants } from "framer-motion";

import { Moon, Sun } from "react-feather";

import styles from "./DarkmodeToggle.module.css";

import { useTheme } from "@/contexts/ThemeContext";

const loadFeatures = () => import("../../features").then((res) => res.default);

// `transform` instead of `scale`: see Auth.tsx. The whole page takes other colours at the same moment.
const iconVariants: Variants = {
  hidden: { transform: "scale(0.6)" },
  show: { transform: "scale(1)", transition: { type: "spring", duration: 0.3, bounce: 0.3 } },
  exit: { transform: "scale(0.6)", transition: { duration: 0.1 } },
};
const STILL: Variants = {};

/** Switches between light and dark. "Automatic" can be chosen on the Settings page. */
function DarkmodeToggle() {
  const { shown: theme, setTheme } = useTheme();
  const variants = useReducedMotion() ? STILL : iconVariants;

  const handleClick = () => setTheme(theme === "light" ? "dark" : "light");

  return (
    <LazyMotion features={loadFeatures}>
      <button aria-label='Darkmode toggle' className={styles.wrapper} onClick={handleClick}>
        <AnimatePresence mode='wait' initial={false}>
          {theme === "light" ? (
            <m.div key={theme} variants={variants} initial={"hidden"} animate={"show"} exit={"exit"}>
              <Sun size='1.5rem' />
            </m.div>
          ) : (
            <m.div key={theme} variants={variants} initial={"hidden"} animate={"show"} exit={"exit"}>
              <Moon size='1.5rem' />
            </m.div>
          )}
        </AnimatePresence>
      </button>
    </LazyMotion>
  );
}

export default DarkmodeToggle;
