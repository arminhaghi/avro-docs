/** The "Referenced by" section, on the page that shows it, with the files it fetches answered by the test. */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation, useNavigate, type NavigateFunction } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Item from "../Item";
import { SchemaIndexContext } from "../context/data";
import { createSchemaIndex, IndexEntry } from "../schema/schemaIndex";

const genre = { type: "enum", name: "Genre", namespace: "com.example", symbols: ["DRAMA"] };
const film = { type: "record", name: "Film", namespace: "com.example", fields: [{ name: "genre", type: genre }] };
const series = {
    type: "record",
    name: "Series",
    namespace: "com.example",
    fields: [{ name: "pilot", type: { type: "record", name: "Episode", fields: [{ name: "mood", type: genre }] } }],
};

const files: { [path: string]: unknown } = { "Genre.avsc": genre, "Film.avsc": film, "Series.avsc": series };

const entry = (name: string, type: IndexEntry["type"] = "record"): IndexEntry => (
    { fullName: `com.example.${name}`, namespace: "com.example", name, type, path: `${name}.avsc` }
);

interface Reply {
    ok: boolean;
    status: number;
    json: () => Promise<unknown>;
}

const found = (body: unknown): Reply => ({ ok: true, status: 200, json: () => Promise.resolve(body) });
const missing: Reply = { ok: false, status: 404, json: () => Promise.reject(new Error("no body")) };

/** The requests for the references, which the test answers. Schema files are answered at once. */
let requests: { url: string; init: RequestInit; reply: (reply: Reply) => Promise<void> }[] = [];
let errors: unknown[] = [];
const realFetch = window.fetch;
const realConsoleError = console.error;

let url = "";
let router!: NavigateFunction;

beforeEach(() => {
    localStorage.clear();
    requests = [];
    errors = [];
    console.error = (...args: unknown[]) => errors.push(args);
    window.fetch = ((url: string, init: RequestInit) => {
        if (!url.endsWith("/schema-references.json")) {
            return Promise.resolve(found(files[url.split("/").pop()!]));
        }
        return new Promise<Reply>(resolve => {
            requests.push({
                url,
                init,
                reply: async (reply) => {
                    await act(async () => resolve(reply));
                },
            });
        });
    }) as unknown as typeof window.fetch;
});

afterEach(() => {
    window.fetch = realFetch;
    console.error = realConsoleError;
});

/** Lets a schema file arrive and the page render. */
const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 0)));

const open = async (path: string) => {
    const Page = () => {
        router = useNavigate();
        const { pathname, search } = useLocation();
        url = pathname + search;
        return <Item />;
    };
    const entries = [entry("Genre", "enum"), entry("Film"), entry("Series")];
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

type Uses = { [record: string]: { [field: string]: string } };

/** `fields` fields, spread in turn over `records` records. */
const many = (fields: number, records: number, namespace = "com.example.many."): Uses => {
    const uses: Uses = {};
    for (let i = 0; i < fields; i++) {
        const record = `${namespace}Record${String(i % records).padStart(3, "0")}`;
        uses[record] = { ...uses[record], [`field${String(i).padStart(3, "0")}`]: "" };
    }
    return uses;
};

const PAGE = "/com.example.Genre";

/** Opens the enum's own page and answers its request with these references to it. */
const show = async (uses: Uses) => {
    await open(PAGE);
    await requests[0].reply(found({ references: { "com.example.Genre": uses } }));
};

const section = () => screen.queryByRole("navigation", { name: "Referenced by" });
const chips = () => Array.from(document.querySelectorAll(".ref-link"));
const toggle = () => screen.getByRole("button", { name: /Referenced by/ });

describe("Referenced by", () => {
    it("shows up to 8 fields at once, on a top-level type, each linking to where it is defined", async () => {
        await show({
            ...many(6, 6),
            "com.example.Film": { genre: "" },
            "com.example.Episode": { mood: "com.example.Series" },
        });

        expect(section()).toHaveTextContent("Referenced by:");
        expect(chips()).toHaveLength(8);
        expect(screen.queryByRole("button", { name: /Referenced by/ })).not.toBeInTheDocument();
        const own = screen.getByRole("link", { name: "Film.genre" });
        expect(own).toHaveAttribute("href", "/com.example.Film?field=genre");
        expect(own).toHaveAttribute("title", "com.example.Film.genre");
        expect(screen.getByRole("link", { name: "Episode.mood" }))
            .toHaveAttribute("href", "/com.example.Episode?source=com.example.Series&field=mood");
    });

    it("is shown on the page of a nested type too", async () => {
        await open("/com.example.Episode?source=com.example.Series");
        await requests[0].reply(found({ references: { "com.example.Episode": { "com.example.Series": { pilot: "" } } } }));

        expect(screen.getByRole("link", { name: "Series.pilot" })).toBeInTheDocument();
    });

    it("has no section for a type that nothing uses", async () => {
        await open(PAGE);

        await requests[0].reply(found({ references: {} }));

        expect(section()).not.toBeInTheDocument();
        expect(screen.queryByText(/References/)).not.toBeInTheDocument();
    });

    it("keeps more than 8 behind a button that says how many, and renders none of them", async () => {
        await show(many(9, 1));

        expect(toggle()).toHaveAccessibleName("Referenced by 9 fields in 1 record");
        expect(toggle()).toHaveAttribute("aria-expanded", "false");
        expect(chips()).toEqual([]);
        expect(section()!.querySelector("ul")).toBeNull();

        fireEvent.click(toggle());

        expect(toggle()).toHaveAttribute("aria-expanded", "true");
        expect(document.getElementById(toggle().getAttribute("aria-controls")!)).not.toBeNull();
        expect(chips()).toHaveLength(9);

        fireEvent.click(toggle());

        expect(chips()).toEqual([]);
        expect(section()!.querySelector("ul")).toBeNull();
    });

    it("groups them by the namespace of their record, one group each", async () => {
        // In order of full names, com.a.Zulu, com.a.b.Kilo and com.a.zulu would split com.a.
        const references: Uses = { ...many(6, 6) };
        for (const record of ["Bare", "com.a.Zulu", "com.a.b.Kilo", "com.a.zulu"]) {
            references[record] = { genre: "" };
        }
        await show(references);
        fireEvent.click(toggle());

        const groups = Array.from(document.querySelectorAll(".type-references-namespace"), heading => (
            [heading.textContent, within(heading.parentElement!).getAllByRole("link").map(link => link.textContent)]
        ));
        expect(groups.slice(0, 3)).toEqual([
            ["(no namespace)", ["Bare.genre"]],
            ["com.a", ["Zulu.genre", "zulu.genre"]],
            ["com.a.b", ["Kilo.genre"]],
        ]);
        expect(groups).toHaveLength(4);
    });

    it("renders 100 at first, and 100 more each time it is asked", async () => {
        await show(many(214, 130));
        expect(toggle()).toHaveAccessibleName("Referenced by 214 fields in 130 records");

        fireEvent.click(toggle());
        expect(chips()).toHaveLength(100);

        fireEvent.click(screen.getByRole("button", { name: "Show 100 more" }));
        expect(chips()).toHaveLength(200);

        fireEvent.click(screen.getByRole("button", { name: "Show 14 more" }));
        expect(chips()).toHaveLength(214);
        expect(screen.queryByRole("button", { name: /Show \d+ more/ })).not.toBeInTheDocument();
    });

    it("leads to the field, highlighted, in a record of another file", async () => {
        await show({ "com.example.Film": { genre: "" } });

        fireEvent.click(screen.getByRole("link", { name: "Film.genre" }));
        await settle();

        expect(url).toBe("/com.example.Film?field=genre");
        expect(screen.getByRole("heading", { name: "Film" })).toBeInTheDocument();
        expect(document.querySelector("tr.is-highlighted-row")).toHaveTextContent("genre");
    });

    it("shows nothing, and the rest of the page, while it loads", async () => {
        await open(PAGE);

        expect(screen.getByRole("heading", { name: "Genre" })).toBeInTheDocument();
        expect(screen.getByText("DRAMA")).toBeInTheDocument();
        expect(section()).not.toBeInTheDocument();
        expect(screen.queryByText(/References/)).not.toBeInTheDocument();
    });

    it("is fetched once for the site, checked with the server, and then there from the start", async () => {
        await show({ "com.example.Film": { genre: "" } });
        expect(requests[0].url).toMatch(/\/schema-references\.json$/);
        expect(requests[0].init.cache).toBe("no-cache");

        await go("/com.example.Film");
        await go(PAGE);

        expect(requests).toHaveLength(1);
        expect(screen.getByRole("link", { name: "Film.genre" })).toBeInTheDocument();
    });

    it.each<[string, Reply]>([
        ["the file is missing", missing],
        ["the file is not JSON", { ok: true, status: 200, json: () => Promise.reject(new SyntaxError("bad")) }],
        ["the file has another shape", found({ schemas: [] })],
    ])("says so when %s, and tries again on the next page", async (_case, reply) => {
        await open(PAGE);

        await requests[0].reply(reply);

        expect(screen.getByText("References could not be loaded.")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Genre" })).toBeInTheDocument();
        expect(screen.getByText("DRAMA")).toBeInTheDocument();
        expect(errors).toHaveLength(1);

        await go("/com.example.Film");
        await go(PAGE);
        await requests[1].reply(found({ references: { "com.example.Genre": { "com.example.Film": { genre: "" } } } }));

        expect(screen.queryByText("References could not be loaded.")).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Film.genre" })).toBeInTheDocument();
    });
});
