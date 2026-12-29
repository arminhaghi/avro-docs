/** What the home page says about the whole catalog: how many schemas of each kind, and where they are. */
import { compare, groupByNamespace, NO_NAMESPACE_LABEL, type SchemaIndex } from "./schemaIndex";
import { commonNamespacePrefix } from "./sidebarGroups";
import type { NamedKind } from "./types";

/** Never fewer: grouping at two would put a whole organisation in one row, such as "org.example". */
const MIN_GROUP_DEPTH = 3;

export interface NamespaceGroup {
    name: string;
    count: number;
}

export interface CatalogStats {
    schemas: number;
    /** Only the kinds there are, in a fixed order. */
    kinds: { kind: NamedKind; count: number }[];
    namespaces: number;
    /** Largest first. */
    groups: NamespaceGroup[];
    /** Whether grouping changed nothing, so that a group is just a namespace. */
    groupsAreNamespaces: boolean;
}

/** How many leading segments of a namespace name its group: at least one past what all of them share. */
export function groupDepth(namespaces: string[]): number {
    const prefix = commonNamespacePrefix(namespaces);
    return Math.max(MIN_GROUP_DEPTH, (prefix ? prefix.split(".").length : 0) + 1);
}

/** A namespace shorter than the depth is its own group. */
export function namespaceGroup(namespace: string, depth: number): string {
    return namespace ? namespace.split(".").slice(0, depth).join(".") : NO_NAMESPACE_LABEL;
}

export function catalogStats(index: SchemaIndex): CatalogStats {
    const entries = Array.from(index.values());
    const depth = groupDepth(entries.map(entry => entry.namespace));
    // A record of every kind, so that a new one cannot be left out of the total unnoticed.
    const kinds: Record<NamedKind, number> = { record: 0, enum: 0, fixed: 0 };
    const groups = new Map<string, number>();
    for (const { type, namespace } of entries) {
        kinds[type]++;
        const group = namespaceGroup(namespace, depth);
        groups.set(group, (groups.get(group) ?? 0) + 1);
    }
    const namespaces = groupByNamespace(index);

    return {
        schemas: entries.length,
        kinds: (Object.keys(kinds) as NamedKind[])
            .map(kind => ({ kind, count: kinds[kind] }))
            .filter(({ count }) => count > 0),
        namespaces: namespaces.length,
        groups: Array.from(groups, ([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count || compare(a.name, b.name)),
        groupsAreNamespaces: groups.size === namespaces.length && namespaces.every(({ label }) => groups.has(label)),
    };
}

/** A part of the total as a whole percent. A small part is not rounded away to nothing. */
export function shareLabel(count: number, total: number): string {
    const percent = Math.round(count / total * 100);
    return percent === 0 ? "<1%" : `${percent}%`;
}
