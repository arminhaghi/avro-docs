import { describe, expect, it } from "vitest";
import { buildReferences, readReferences } from "./references";
import { buildIndex, SchemaFile } from "./schemaIndex";

const record = (name: string, fields: unknown[], extra: object = {}) =>
    ({ type: "record", name, namespace: "com.example", fields, ...extra });
const field = (name: string, type: unknown) => ({ name, type });
const array = (items: unknown) => ({ type: "array", items });
const map = (values: unknown) => ({ type: "map", values });
const genre = { type: "enum", name: "Genre", symbols: ["DRAMA"] };

const file = (path: string, schema: unknown): SchemaFile => ({ path, content: JSON.stringify(schema) });

const build = (...files: SchemaFile[]) => buildReferences(files, buildIndex(files).entries).references;

describe("buildReferences", () => {
    const person = record("Person", [field("favourite", genre)]);

    it("lists a record and field once, however many files repeat them", () => {
        const references = build(
            file("Film.avsc", record("Film", [field("director", person), field("genre", "Genre")])),
            file("Person.avsc", person),
            file("Series.avsc", record("Series", [field("creator", person)])),
        );

        expect(references["com.example.Genre"]).toEqual({
            "com.example.Film": { genre: "" },
            "com.example.Person": { favourite: "" },
        });
        expect(references["com.example.Person"]).toEqual({
            "com.example.Film": { director: "" },
            "com.example.Series": { creator: "" },
        });
    });

    it("sends each field to the record's own file, or else to the first file by path that has it", () => {
        const own = record("Person", [field("favourite", genre)]);
        const extended = record("Person", [field("favourite", genre), field("avoids", "Genre")]);
        const references = build(
            file("z/Series.avsc", record("Series", [field("creator", extended)])),
            file("m/Person.avsc", own),
            file("a/Film.avsc", record("Film", [field("director", extended)])),
        );

        // The own file sorts after Film.avsc, and still serves what it has itself.
        expect(references["com.example.Genre"]["com.example.Person"]).toEqual({
            avoids: "com.example.Film",
            favourite: "",
        });
    });

    it("names the source of a record that has no file of its own", () => {
        const credit = record("Credit", [field("genre", genre)]);
        const references = build(
            file("Series.avsc", record("Series", [field("credit", credit)])),
            file("Film.avsc", record("Film", [field("credit", credit)])),
        );

        expect(references["com.example.Genre"]).toEqual({ "com.example.Credit": { genre: "com.example.Film" } });
    });

    it("sees a type through arrays, maps and unions, but not through the fields of an inline record", () => {
        const references = build(file("Film.avsc", record("Film", [
            field("direct", genre),
            field("many", array("Genre")),
            field("byRegion", map(["null", array("com.example.Genre")])),
            field("wrapped", { type: "Genre" }),
            field("both", ["Genre", array("Genre")]),
            field("cut", record("Cut", [field("mood", "Genre")])),
        ])));

        expect(Object.keys(references["com.example.Genre"]["com.example.Film"]))
            .toEqual(["both", "byRegion", "direct", "many", "wrapped"]);
        expect(references["com.example.Genre"]["com.example.Cut"]).toEqual({ mood: "com.example.Film" });
        expect(references["com.example.Cut"]).toEqual({ "com.example.Film": { cut: "" } });
    });

    it("leaves out a record's references to itself", () => {
        const references = build(file("Film.avsc", record("Film", [
            field("sequel", ["null", "Film"]),
            field("cuts", array("Film")),
        ])));

        expect(references).toEqual({});
    });

    it("leaves out a name that the file does not define, even if another file does", () => {
        const references = build(
            file("Genre.avsc", { ...genre, namespace: "com.example" }),
            file("Film.avsc", record("Film", [field("genre", "Genre")])),
        );

        expect(references).toEqual({});
    });

    it("counts only the files that are in the index", () => {
        const film = record("Film", [field("genre", genre)]);
        const references = build(
            file("a.avsc", film),
            // A second definition of Film, a file that is not a named type and one that is not JSON.
            file("b.avsc", record("Film", [field("mood", genre)])),
            file("c.avsc", [record("Loose", [field("genre", genre)])]),
            { path: "d.avsc", content: "{ not json" },
        );

        expect(references).toEqual({ "com.example.Genre": { "com.example.Film": { genre: "" } } });
    });

    it("reads a file that starts with a byte order mark", () => {
        const references = build({
            path: "Film.avsc",
            content: `\uFEFF${JSON.stringify(record("Film", [field("genre", genre)]))}`,
        });

        expect(references["com.example.Genre"]).toBeDefined();
    });

    it("is in code unit order, whatever order the files come in", () => {
        const mood = { type: "enum", name: "Mood", symbols: ["CALM"] };
        const files = [
            file("1.avsc", record("zebra", [field("b", mood), field("B", "Mood"), field("a", genre)])),
            file("2.avsc", record("Alpha", [field("x", mood), field("y", genre)])),
        ];
        const json = JSON.stringify(build(...files));

        expect(JSON.stringify(build(...[...files].reverse()))).toBe(json);
        expect(json).toBe(JSON.stringify({
            "com.example.Genre": { "com.example.Alpha": { y: "" }, "com.example.zebra": { a: "" } },
            "com.example.Mood": { "com.example.Alpha": { x: "" }, "com.example.zebra": { B: "", b: "" } },
        }));
    });
});

describe("readReferences", () => {
    it("reads back what was built, names that every object has among them", () => {
        const odd = { type: "enum", name: "constructor", symbols: ["A"] };
        const files = [file("toString.avsc", { type: "record", name: "toString", fields: [field("__proto__", odd)] })];

        const read = readReferences(JSON.parse(JSON.stringify(buildReferences(files, buildIndex(files).entries))))!;

        expect(read.get("constructor")).toEqual([{ recordFullName: "toString", fieldName: "__proto__", source: undefined }]);
        expect(read.get("valueOf")).toBeUndefined();
        expect(read.size).toBe(1);
    });

    it("gives the source only where there is one", () => {
        const read = readReferences({ references: { Genre: { Film: { genre: "", mood: "Series" } } } })!;

        expect(read.get("Genre")?.map(ref => ref.source)).toEqual([undefined, "Series"]);
    });

    it.each([
        ["nothing", null],
        ["a list", []],
        ["the schema index", { schemas: [] }],
        ["a target without records", { references: { Genre: null } }],
        ["a record without fields", { references: { Genre: { Film: ["genre"] } } }],
        ["a field without a source", { references: { Genre: { Film: { genre: null } } } }],
    ])("rejects %s", (_what, value) => {
        expect(readReferences(value)).toBeUndefined();
    });
});
