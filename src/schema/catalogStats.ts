/** What the home page says about the whole catalog: how many schemas of each kind, and where they are. */
import { isInNamespace } from "./names";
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
    /** The pinned groups in the order they were given, then the others, largest first. */
    groups: NamespaceGroup[];
    /** How many of the first groups are pinned. */
    pinned: number;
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

/**
 * `pins` are namespaces that form a group each, with everything below them. The other schemas are grouped
 * by depth, which goes by all namespaces, so that a pin does not rename the groups beside it.
 */
export function catalogStats(index: SchemaIndex, pins: readonly string[] = []): CatalogStats {
    const entries = Array.from(index.values());
    const depth = groupDepth(entries.map(entry => entry.namespace));
    // A record of every kind, so that a new one cannot be left out of the total unnoticed.
    const kinds: Record<NamedKind, number> = { record: 0, enum: 0, fixed: 0 };
    // Of the pins that hold a namespace the longest is the most specific, so it is tried first.
    const bySpecificity = [...pins].sort((a, b) => b.length - a.length);
    const counts = new Map<string, number>();
    for (const { type, namespace } of entries) {
        kinds[type]++;
        const group = bySpecificity.find(pin => isInNamespace(namespace, pin)) ?? namespaceGroup(namespace, depth);
        counts.set(group, (counts.get(group) ?? 0) + 1);
    }
    const namespaces = groupByNamespace(index);
    const groups = Array.from(counts, ([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || compare(a.name, b.name));
    // In the order given. A pin that took no schema is not a group.
    const pinned = Array.from(new Set(pins)).flatMap(pin => groups.filter(({ name }) => name === pin));

    return {
        schemas: entries.length,
        kinds: (Object.keys(kinds) as NamedKind[])
            .map(kind => ({ kind, count: kinds[kind] }))
            .filter(({ count }) => count > 0),
        namespaces: namespaces.length,
        groups: [...pinned, ...groups.filter(group => !pinned.includes(group))],
        pinned: pinned.length,
        groupsAreNamespaces: counts.size === namespaces.length && namespaces.every(({ label }) => counts.has(label)),
    };
}

/** A part of the total as a whole percent. A small part is not rounded away to nothing. */
export function shareLabel(count: number, total: number): string {
    const percent = Math.round(count / total * 100);
    return percent === 0 ? "<1%" : `${percent}%`;
}
