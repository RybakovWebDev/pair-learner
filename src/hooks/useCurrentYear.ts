import { useHydrated } from "./useHydrated";

/** The pages are made when the site is built, which may have been last year. React has to find the same year on them first. */
export const useCurrentYear = () => (useHydrated() ? String(new Date().getFullYear()) : process.env.BUILD_YEAR!);
