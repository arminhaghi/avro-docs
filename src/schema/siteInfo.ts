/**
 * What a site says about itself: the optional keys of schema-index.json. The command checks its options
 * with these rules, and the app checks the file with them again, as it may have been edited by hand.
 */
import type { JsonObject } from "./types";

export interface SiteInfo {
    title?: string;
    repoUrl?: string;
    /** The version of the schemas, as free text. */
    release?: string;
    /** Whether to show the schema browser sidebar on type pages. Default true. */
    sidebar?: boolean;
    /** Namespaces pinned as groups in the home page's breakdown, in the order they are listed. */
    groups?: string[];
}

export const DEFAULT_TITLE = "Avro Docs";
export const MAX_TITLE_LENGTH = 80;
export const MAX_RELEASE_LENGTH = 40;

/** The value to use, or why there is one that cannot be used. Neither means that none was given. */
export interface Checked {
    value?: string;
    /** Worded to follow the name of what holds the value. */
    problem?: string;
}

// Control characters, and the two other characters that break a line.
const unprintable = /[\p{Cc}\u2028\u2029]/u;

export function checkLabel(text: string, maxLength: number): Checked {
    const value = text.trim();
    if (!value) {
        return {};
    }
    if (unprintable.test(value)) {
        return { problem: "cannot contain control characters, such as line breaks" };
    }
    // Counted as characters, not as the UTF-16 units that "length" counts.
    if ([...value].length > maxLength) {
        return { problem: `can be at most ${maxLength} characters` };
    }
    return { value };
}

/**
 * A namespace to group by. Only what cannot be one is refused: the app shows the names in schemas as they
 * are written, so no letters are ruled out here either.
 */
export function checkNamespace(text: string): Checked {
    const value = text.trim();
    if (!value) {
        return {};
    }
    if (unprintable.test(value)) {
        return { problem: "cannot contain control characters, such as line breaks" };
    }
    if (value.includes(",")) {
        return { problem: "takes one namespace without commas; repeat the option for each one" };
    }
    if (/\s/.test(value)) {
        return { problem: "cannot contain spaces" };
    }
    if (/[*?]/.test(value)) {
        return { problem: "cannot contain wildcards; a namespace takes in all that are below it" };
    }
    if (value.split(".").includes("")) {
        return { problem: "cannot have an empty part, as in \"a..b\" or with a dot at either end" };
    }
    return { value };
}

/** Each group once, where it was first given. Undefined if there are none. */
export function groupList(groups: string[]): string[] | undefined {
    return groups.length > 0 ? Array.from(new Set(groups)) : undefined;
}

/**
 * Only a web address can become a link on the site. The messages never repeat the address:
 * it may hold a token, and they end up in build logs.
 */
export function checkRepoUrl(text: string): Checked {
    const trimmed = text.trim();
    if (!trimmed) {
        return {};
    }
    let url: URL | undefined;
    try {
        url = new URL(trimmed);
    } catch {
        // Not an absolute URL.
    }
    if (url?.protocol !== "http:" && url?.protocol !== "https:") {
        return { problem: "must be an absolute http: or https: URL" };
    }
    if (url.username || url.password) {
        return { problem: "must not contain a user name or password, because it is shown on the site" };
    }
    return { value: url.href };
}

/** The site information in a parsed schema-index.json. What cannot be used is left out. */
export function readSiteInfo(index: JsonObject): SiteInfo {
    const read = (value: unknown, check: (text: string) => Checked) =>
        typeof value === "string" ? check(value).value : undefined;
    return {
        title: read(index.title, text => checkLabel(text, MAX_TITLE_LENGTH)),
        repoUrl: read(index.repoUrl, checkRepoUrl),
        release: read(index.release, text => checkLabel(text, MAX_RELEASE_LENGTH)),
        sidebar: typeof index.sidebar === "boolean" ? index.sidebar : undefined,
        groups: Array.isArray(index.groups)
            ? groupList(index.groups.map(group => read(group, checkNamespace)).filter(group => group !== undefined))
            : undefined,
    };
}
