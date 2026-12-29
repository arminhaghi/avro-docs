import { describe, expect, it } from "vitest";
import { collectNamedTypes, toNamedDefinition } from "./collect";
import { findDependencies } from "./dependencies";

/** The names of what a schema's top-level type uses. */
const dependencies = (schema: unknown) => {
    const { direct, indirect } = findDependencies(toNamedDefinition(schema, "")!, collectNamedTypes(schema));
    return { direct: direct.map(type => type.fullName), indirect: indirect.map(type => type.fullName) };
};

const record = (name: string, ...types: unknown[]) => (
    { type: "record", name, fields: types.map((type, i) => ({ name: `f${i}`, type })) }
);
const enumType = (name: string) => ({ type: "enum", name, symbols: ["A"] });

describe("findDependencies", () => {
    it("has as direct what the fields use, through arrays, maps and unions, by name", () => {
        const schema = {
            ...record(
                "Film",
                { type: "array", items: enumType("Genre") },
                { type: "map", values: ["null", { type: "fixed", name: "Digest", size: 4 }] },
                ["null", { type: "array", items: { type: "map", values: record("Credit", "string") } }],
                "Genre",
                "string",
                { type: "long", logicalType: "timestamp-millis" },
            ),
            namespace: "com.example",
        };

        expect(dependencies(schema)).toEqual({
            direct: ["com.example.Credit", "com.example.Digest", "com.example.Genre"],
            indirect: [],
        });
    });

    it("has as indirect what is reached only through those, however deep", () => {
        const schema = record(
            "Film",
            record("Credit", record("Person", enumType("Country")), "Role"),
            enumType("Role"),
        );

        // Role is used by Film itself too, and so is direct.
        expect(dependencies(schema)).toEqual({ direct: ["Credit", "Role"], indirect: ["Country", "Person"] });
    });

    it("leaves out the record itself and ends at recursion", () => {
        const schema = record("Film", ["null", "Film"], record("Sequel", "Film", record("Scene", "Sequel", "Scene")));

        expect(dependencies(schema)).toEqual({ direct: ["Sequel"], indirect: ["Scene"] });
    });

    it("leaves out a name that the file does not define", () => {
        expect(dependencies(record("Film", "com.example.Studio", { type: "array", items: "Award" })))
            .toEqual({ direct: [], indirect: [] });
    });

    it("has nothing for an enum or a fixed type", () => {
        expect(dependencies(enumType("Genre"))).toEqual({ direct: [], indirect: [] });
        expect(dependencies({ type: "fixed", name: "Digest", size: 4 })).toEqual({ direct: [], indirect: [] });
    });
});
