import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** False on the server and for the first render in the browser, then true. For what only the browser knows, such as saved
 * settings: rendering it at once would differ from the server's HTML. */
export const useHydrated = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
