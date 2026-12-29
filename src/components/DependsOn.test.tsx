/** The "Depends on" section, on the page that shows it. */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate, type NavigateFunction } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Item from "../Item";
import { SchemaIndexContext } from "../context/data";
import { createSchemaIndex, IndexEntry } from "../schema/schemaIndex";

const field = (name: string, type: unknown) => ({ name, type });
const enumType = (name: string) => ({ type: "enum", name, symbols: ["A"] });
const record = (name: string, fields: unknown[]) => ({ type: "record", name, fields });
const top = (name: string, fields: unknown[]) => ({ ...record(name, fields), namespace: "com.example" });

/** `count` enums, as fields of a record. */
const enums = (count: number) => Array.from({ length: count }, (_, i) => field(`e${i}`, enumType(`Kind${i}`)));

const files: { [path: string]: unknown } = {
    "Film.avsc": top("Film", [
        field("credits", { type: "array", items: record("Credit", [field("person", record("Person", [
            field("country", enumType("Country")),
        ]))]) }),
        field("genre", enumType("Genre")),
        field("studio", "Studio"),
        field("sequel", ["null", "Film"]),
    ]),
    // 8 direct types and 1 indirect, and then 9 direct.
    "Eight.avsc": top("Eight", [...enums(7), field("inner", record("Inner", [field("deep", enumType("Deep"))]))]),
    "Nine.avsc": top("Nine", [...enums(8), field("inner", record("Inner", [field("deep", enumType("Deep"))]))]),
    "Plain.avsc": top("Plain", [field("title", "string")]),
    "Genre.avsc": { ...enumType("Genre"), namespace: "com.example" },
    "Digest.avsc": { type: "fixed", name: "Digest", namespace: "com.example", size: 4 },
};

const entries: IndexEntry[] = Object.keys(files).map(path => {
    const name = path.replace(".avsc", "");
    const type = name === "Genre" ? "enum" : name === "Digest" ? "fixed" : "record";
    return { fullName: `com.example.${name}`, namespace: "com.example", name, type, path };
});

const realFetch = window.fetch;
let router!: NavigateFunction;

beforeEach(() => {
    localStorage.clear();
    window.fetch = ((url: string) => Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve(url.endsWith("/schema-references.json") ? { references: {} } : files[url.split("/").pop()!]),
    })) as unknown as typeof window.fetch;
});

afterEach(() => {
    window.fetch = realFetch;
});

const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 0)));

const open = async (path: string) => {
    const Page = () => {
        router = useNavigate();
        return <Item />;
    };
    render(
        <SchemaIndexContext value={createSchemaIndex(entries)}>
            <MemoryRouter initialEntries={[path]}>
                <Routes>
                    <Route path="/:item" element={<Page />} />
                </Routes>
            </MemoryRouter>
        </SchemaIndexContext>,
    );
    await settle();
};

const go = async (path: string) => {
    await act(async () => {
        await router(path);
    });
    await settle();
};

const section = () => screen.queryByRole("navigation", { name: "Depends on" });
const names = () => within(section()!).queryAllByRole("link").map(link => link.textContent);
const toggle = () => within(section()!).getByRole("button");

describe("Depends on", () => {
    it("shows the direct types, each linking to where the field table links it, and keeps the rest behind a button", async () => {
        await open("/com.example.Film");

        expect(section()).toHaveTextContent("Depends on:");
        // Neither the record itself nor Studio, which the file does not define.
        expect(names()).toEqual(["Credit", "Genre"]);
        const link = within(section()!).getByRole("link", { name: "Genre" });
        expect(link).toHaveAttribute("href", "/com.example.Genre?source=com.example.Film");
        expect(link).toHaveAttribute("title", "com.example.Genre");
        const table = within(document.querySelector<HTMLElement>(".record-table")!);
        expect(table.getByRole("link", { name: "Genre" })).toHaveAttribute("href", link.getAttribute("href"));

        expect(toggle()).toHaveAccessibleName("Depends on: + 2 indirect");
        expect(toggle()).toHaveAttribute("aria-expanded", "false");

        fireEvent.click(toggle());

        expect(toggle()).toHaveAttribute("aria-expanded", "true");
        expect(document.getElementById(toggle().getAttribute("aria-controls")!)).toHaveTextContent("Indirect");
        expect(names()).toEqual(["Credit", "Genre", "Country", "Person"]);
    });

    it("is worked out for a nested record from the file it is shown from", async () => {
        await open("/com.example.Credit?source=com.example.Film");

        expect(names()).toEqual(["Person"]);
        expect(within(section()!).getByRole("link", { name: "Person" }))
            .toHaveAttribute("href", "/com.example.Person?source=com.example.Film");
        expect(toggle()).toHaveAccessibleName("Depends on: + 1 indirect");
    });

    it("shows up to 8 direct types at once", async () => {
        await open("/com.example.Eight");

        expect(names()).toHaveLength(8);
        expect(toggle()).toHaveAccessibleName("Depends on: + 1 indirect");
    });

    it("keeps more than 8 behind a button, and then lists the direct ones and the indirect ones", async () => {
        await open("/com.example.Nine");

        expect(section()).toHaveTextContent("Depends on:");
        expect(toggle()).toHaveTextContent("10 types");
        expect(toggle()).toHaveAccessibleName("Depends on: 10 types");
        expect(names()).toEqual([]);

        fireEvent.click(toggle());

        expect(names()).toHaveLength(10);
        expect(names()[9]).toBe("Deep");
        expect(within(section()!).getByText("Indirect")).toBeInTheDocument();
    });

    it.each(["Plain", "Genre", "Digest"])("has no section on the page of %s, which uses no named type", async (name) => {
        await open(`/com.example.${name}`);

        expect(screen.getByRole("heading", { name })).toBeInTheDocument();
        expect(section()).not.toBeInTheDocument();
    });

    it("is closed again on the page of another type, also one already loaded", async () => {
        await open("/com.example.Eight");
        await go("/com.example.Film");
        fireEvent.click(toggle());

        await go("/com.example.Eight");

        expect(toggle()).toHaveAttribute("aria-expanded", "false");
        await go("/com.example.Film");
        expect(toggle()).toHaveAttribute("aria-expanded", "false");
    });
});
