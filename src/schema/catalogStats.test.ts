import { describe, expect, it } from "vitest";
import { catalogStats, groupDepth, namespaceGroup, shareLabel } from "./catalogStats";
import { createSchemaIndex, IndexEntry, NO_NAMESPACE_LABEL } from "./schemaIndex";
import type { NamedKind } from "./types";

/** An index with one type in each of the namespaces given, repeats included. */
const indexOf = (namespaces: string[], kind: (position: number) => NamedKind = () => "record") =>
    createSchemaIndex(namespaces.map((namespace, position): IndexEntry => {
        const name = `Star${position}`;
        const fullName = namespace ? `${namespace}.${name}` : name;
        return { fullName, namespace, name, type: kind(position), path: `${name}.avsc` };
    }));

const groupsOf = (namespaces: string[]) =>
    catalogStats(indexOf(namespaces)).groups.map(({ name, count }) => [name, count]);

describe("groupDepth", () => {
    it("is one segment past what all namespaces share", () => {
        expect(groupDepth(["com.example.movies.titles", "com.example.movies.people"])).toBe(4);
    });

    it.each([
        ["nothing is shared", ["com.acme.x.y", "org.other.z"]],
        ["little is shared", ["org.example.stars", "org.example.planets"]],
        ["there is one namespace", ["com.example.movies.titles"]],
        ["there is none", [""]],
    ])("is at least three when %s", (_case, namespaces) => {
        expect(groupDepth(namespaces)).toBe(3);
    });
});

describe("namespaceGroup", () => {
    it("is the first segments of the namespace", () => {
        expect(namespaceGroup("org.example.sky.stars.variable", 3)).toBe("org.example.sky");
    });

    it("is the whole of a shorter namespace", () => {
        expect(namespaceGroup("org.example", 4)).toBe("org.example");
    });

    it("is the label for schemas without a namespace", () => {
        expect(namespaceGroup("", 3)).toBe(NO_NAMESPACE_LABEL);
    });
});

describe("catalogStats", () => {
    it("groups below a shared prefix", () => {
        expect(groupsOf([
            "com.example.movies.titles",
            "com.example.movies.titles.extras",
            "com.example.movies.people",
        ])).toEqual([["com.example.movies.titles", 2], ["com.example.movies.people", 1]]);
    });

    it("groups at three segments when nothing is shared, never just two", () => {
        expect(groupsOf(["com.acme.x.y", "com.acme.x.z", "org.other.z"]))
            .toEqual([["com.acme.x", 2], ["org.other.z", 1]]);
    });

    it("puts schemas without a namespace in one group", () => {
        expect(groupsOf(["", "org.example.stars", ""])).toEqual([[NO_NAMESPACE_LABEL, 2], ["org.example.stars", 1]]);
    });

    it("orders groups by size, then by name", () => {
        expect(groupsOf(["org.sky.c", "org.sky.b", "org.sky.d", "org.sky.d", "org.sky.a"]))
            .toEqual([["org.sky.d", 2], ["org.sky.a", 1], ["org.sky.b", 1], ["org.sky.c", 1]]);
    });

    it("counts schemas, and namespaces as groupByNamespace does", () => {
        const stats = catalogStats(indexOf(["", "org.example.sky.a", "org.example.sky.a", "org.example.sky.b"]));

        expect(stats.schemas).toBe(4);
        expect(stats.namespaces).toBe(3);
        expect(stats.groups.reduce((total, group) => total + group.count, 0)).toBe(4);
    });

    it("counts each kind there is, records first", () => {
        const kinds: NamedKind[] = ["fixed", "record", "record"];

        expect(catalogStats(indexOf(["a", "a", "a"], position => kinds[position])).kinds)
            .toEqual([{ kind: "record", count: 2 }, { kind: "fixed", count: 1 }]);
    });

    it.each([
        ["every namespace is its own group", ["org.example.stars", "org.example.planets"], true],
        ["a group holds two namespaces", ["org.example.sky.a", "org.example.sky.b", "org.other.sea"], false],
        ["a group is only the start of its namespace", ["com.acme.x.y", "org.other.z"], false],
    ])("knows that %s", (_case, namespaces, same) => {
        expect(catalogStats(indexOf(namespaces)).groupsAreNamespaces).toBe(same);
    });

    it("is empty for an empty index", () => {
        expect(catalogStats(indexOf([]))).toMatchObject({ schemas: 0, kinds: [], namespaces: 0, groups: [] });
    });
});

describe("shareLabel", () => {
    it.each([
        [1, 1, "100%"],
        [1, 3, "33%"],
        [2, 3, "67%"],
        [1, 200, "1%"],
        [1, 201, "<1%"],
        [1, 5000, "<1%"],
    ])("gives %i of %i as %s", (count, total, label) => {
        expect(shareLabel(count, total)).toBe(label);
    });
});
