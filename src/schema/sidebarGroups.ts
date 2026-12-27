import { groupByNamespace, type IndexEntry, type SchemaIndex } from "./schemaIndex";
import type { NamedKind } from "./types";

/** Small catalogs open every namespace by default; larger ones start collapsed except the active one. */
export const AUTO_EXPAND_MAX_SCHEMAS = 25;
export const AUTO_EXPAND_MAX_GROUPS = 8;

/** Maximum rows rendered per open namespace before revealing the rest on demand. */
export const GROUP_PAGE_SIZE = 50;

const CANONICAL_KINDS: NamedKind[] = ["record", "enum", "fixed"];

export interface SidebarGroup {
    key: string;
    fullLabel: string;
    displayLabel: string;
    entries: IndexEntry[];
}

export interface SidebarData {
    allGroups: SidebarGroup[];
    commonPrefix: string;
    availableKinds: NamedKind[];
    defaultOpenAll: boolean;
}

/**
 * Longest leading dot-separated namespace prefix shared by all non-empty namespaces,
 * leaving every namespace with at least one segment after stripping.
 */
export function commonNamespacePrefix(namespaces: string[]): string {
    const unique = Array.from(new Set(namespaces.filter(ns => ns !== "")));
    if (unique.length < 2) {
        return "";
    }
    const split = unique.map(ns => ns.split("."));
    const minLength = Math.min(...split.map(parts => parts.length));
    const maxShared = minLength - 1;
    if (maxShared <= 0) {
        return "";
    }
    const shared: string[] = [];
    for (let i = 0; i < maxShared; i++) {
        const segment = split[0][i];
        if (split.every(parts => parts[i] === segment)) {
            shared.push(segment);
        } else {
            break;
        }
    }
    return shared.join(".");
}

export function shouldStartExpanded(schemaCount: number, groupCount: number): boolean {
    return schemaCount <= AUTO_EXPAND_MAX_SCHEMAS && groupCount <= AUTO_EXPAND_MAX_GROUPS;
}

export function buildSidebarData(index: SchemaIndex): SidebarData {
    const rawGroups = groupByNamespace(index);
    const presentKinds = new Set<NamedKind>();
    const namespaces: string[] = [];

    index.forEach(entry => {
        presentKinds.add(entry.type);
        namespaces.push(entry.namespace);
    });

    const commonPrefix = commonNamespacePrefix(namespaces);
    const prefixDot = commonPrefix ? `${commonPrefix}.` : "";

    const allGroups: SidebarGroup[] = rawGroups.map(group => ({
        key: group.label,
        fullLabel: group.label,
        displayLabel: prefixDot && group.label.startsWith(prefixDot)
            ? group.label.slice(prefixDot.length)
            : group.label,
        entries: group.entries,
    }));

    return {
        allGroups,
        commonPrefix,
        availableKinds: CANONICAL_KINDS.filter(kind => presentKinds.has(kind)),
        defaultOpenAll: shouldStartExpanded(index.size, allGroups.length),
    };
}

export function filterSidebarGroups(
    allGroups: SidebarGroup[],
    query: string,
    kind: NamedKind | "all",
): { groups: SidebarGroup[]; matchCount: number } {
    const needle = query.trim().toLowerCase();
    if (!needle && kind === "all") {
        return {
            groups: allGroups,
            matchCount: allGroups.reduce((total, group) => total + group.entries.length, 0),
        };
    }
    const groups: SidebarGroup[] = [];
    let matchCount = 0;

    for (const group of allGroups) {
        const entries = group.entries.filter(entry =>
            (kind === "all" || entry.type === kind)
            && (!needle || entry.fullName.toLowerCase().includes(needle)),
        );
        if (entries.length > 0) {
            groups.push({ ...group, entries });
            matchCount += entries.length;
        }
    }
    return { groups, matchCount };
}
