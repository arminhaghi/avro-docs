/** How a reader last left the home page's breakdown, kept and scoped like their saved pages. */
import { readText, storageKey, writeText } from "./savedPages";

/** Closed, unless it was left open. */
export const readBreakdownOpen = (): boolean => readText(storageKey("breakdown")) === "open";

export function writeBreakdownOpen(open: boolean): void {
    writeText(storageKey("breakdown"), open ? "open" : "closed");
}
