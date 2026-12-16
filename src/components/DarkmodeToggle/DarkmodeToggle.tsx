import { AnimatePresence, LazyMotion, m, Variants } from "framer-motion";

import { Moon, Sun } from "react-feather";

import styles from "./DarkmodeToggle.module.css";

import { useTheme } from "@/contexts/ThemeContext";

const loadFeatures = () => import("../../features").then((res) => res.default);

const iconVariants: Variants = {
  hidden: { scale: 0.6 },
  show: { scale: 1 },
  exit: {
    scale: 0.6,
    transition: { duration: 0.1 },
  },
};

/** Switches between light and dark. "Automatic" can be chosen on the Settings page. */
function DarkmodeToggle() {
  const { shown: theme, setTheme } = useTheme();

  const handleClick = () => setTheme(theme === "light" ? "dark" : "light");

  return (
    <LazyMotion features={loadFeatures}>
      <button aria-label='Darkmode toggle' className={styles.wrapper} onClick={handleClick}>
        <AnimatePresence mode='wait' initial={false}>
          {theme === "light" ? (
            <m.div key={theme} variants={iconVariants} initial={"hidden"} animate={"show"} exit={"exit"}>
              <Sun size='1.5rem' />
            </m.div>
          ) : (
            <m.div key={theme} variants={iconVariants} initial={"hidden"} animate={"show"} exit={"exit"}>
              <Moon size='1.5rem' />
            </m.div>
          )}
        </AnimatePresence>
      </button>
    </LazyMotion>
  );
}

export default DarkmodeToggle;
