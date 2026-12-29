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
/** The links to fields, one for each reference, and the entries, one for each record. */
const chips = () => Array.from(document.querySelectorAll(".ref-field"));
const entries = () => Array.from(document.querySelectorAll(".ref-entry"));
const fieldNames = () => chips().map(chip => chip.getAttribute("aria-label"));
const toggle = () => screen.getByRole("button", { name: /Referenced by/ });
const filter = () => screen.getByRole("searchbox", { name: "Filter references by record or field name" });
const search = (value: string) => fireEvent.change(filter(), { target: { value } });
const matches = () => within(section()!).getByRole("status");
/** The part of the open panel that scrolls. */
const list = () => document.querySelector<HTMLElement>(".type-references-scroll")!;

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

        expect(section()).toHaveTextContent("Referenced by:");
        expect(toggle()).toHaveTextContent("1 record \u00b7 9 fields");
        // The label of the row is part of the name: the counts alone do not say what they count.
        expect(toggle()).toHaveAccessibleName("Referenced by: 1 record \u00b7 9 fields");
        expect(toggle()).toHaveAttribute("aria-expanded", "false");
        expect(chips()).toEqual([]);
        expect(section()!.querySelector("ul")).toBeNull();

        fireEvent.click(toggle());

        expect(toggle()).toHaveAttribute("aria-expanded", "true");
        expect(document.getElementById(toggle().getAttribute("aria-controls")!)).not.toBeNull();
        expect(chips()).toHaveLength(9);
        expect(toggle()).toHaveAccessibleName("Referenced by: 1 record \u00b7 9 fields");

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
            [heading.textContent, Array.from(heading.parentElement!.querySelectorAll(".ref-field"), link => link.getAttribute("aria-label"))]
        ));
        expect(groups.slice(0, 3)).toEqual([
            ["(no namespace)", ["Bare.genre"]],
            ["com.a", ["Zulu.genre", "zulu.genre"]],
            ["com.a.b", ["Kilo.genre"]],
        ]);
        expect(groups).toHaveLength(4);
    });

    it("has one entry per record, with its name and each of its fields as links", async () => {
        await show({ "com.example.Film": { originalGenre: "", genre: "" }, "com.example.Series": { genre: "" } });

        expect(entries()).toHaveLength(2);
        const film = within(entries()[0] as HTMLElement);
        expect(film.getAllByRole("link").map(link => link.textContent)).toEqual(["Film", "genre", "originalGenre"]);
        const record = film.getByRole("link", { name: "Film" });
        expect(record).toHaveAttribute("href", "/com.example.Film");
        expect(record).toHaveAttribute("title", "com.example.Film");
        const field = film.getByRole("link", { name: "Film.originalGenre" });
        expect(field).toHaveAttribute("href", "/com.example.Film?field=originalGenre");
        expect(field).toHaveAttribute("title", "com.example.Film.originalGenre");
        expect(film.getByRole("list", { name: "Fields of Film" })).toBeInTheDocument();
    });

    it("links a record to its own file when the sources of its fields differ, and each field to its own", async () => {
        await show({
            "com.example.Mixed": { a: "com.example.Series", b: "" },
            "com.example.Nested": { a: "com.example.Film", b: "com.example.Series" },
        });
        const link = (name: string) => screen.getByRole("link", { name });

        expect(link("Mixed")).toHaveAttribute("href", "/com.example.Mixed");
        expect(link("Mixed.a")).toHaveAttribute("href", "/com.example.Mixed?source=com.example.Series&field=a");
        expect(link("Mixed.b")).toHaveAttribute("href", "/com.example.Mixed?field=b");
        expect(link("Nested")).toHaveAttribute("href", "/com.example.Nested?source=com.example.Film");
        expect(link("Nested.b")).toHaveAttribute("href", "/com.example.Nested?source=com.example.Series&field=b");
    });

    it("has only the link to the record for a field without a name", async () => {
        await show({ "com.example.Episode": { "": "com.example.Series" } });

        expect(screen.getByRole("link", { name: "Episode" }))
            .toHaveAttribute("href", "/com.example.Episode?source=com.example.Series");
        expect(chips()).toEqual([]);
        expect(within(section()!).getAllByRole("link")).toHaveLength(1);
    });

    it("renders 100 records at first, and 100 more each time, keeping the fields of one together", async () => {
        await show(many(460, 230));
        expect(toggle()).toHaveAccessibleName("Referenced by: 230 records \u00b7 460 fields");

        fireEvent.click(toggle());
        expect(entries()).toHaveLength(100);
        expect(chips()).toHaveLength(200);

        fireEvent.click(screen.getByRole("button", { name: "Show 100 more" }));
        expect(entries()).toHaveLength(200);

        fireEvent.click(screen.getByRole("button", { name: "Show 30 more" }));
        expect(entries()).toHaveLength(230);
        expect(chips()).toHaveLength(460);
        expect(screen.queryByRole("button", { name: /Show \d+ more/ })).not.toBeInTheDocument();
    });

    it("moves the focus to the first record that is new when more is shown", async () => {
        await show(many(230, 230));
        fireEvent.click(toggle());

        fireEvent.click(screen.getByRole("button", { name: "Show 100 more" }));
        expect(entries()[100].firstElementChild).toHaveFocus();

        fireEvent.click(screen.getByRole("button", { name: "Show 30 more" }));
        expect(entries()[200].firstElementChild).toHaveFocus();
    });

    it("keeps the filter above the part that scrolls, and the button for more at its end", async () => {
        await show(many(230, 230));
        fireEvent.click(toggle());

        expect(list()).not.toContainElement(filter());
        expect(list()).not.toContainElement(matches());
        expect(list().lastElementChild).toBe(screen.getByRole("button", { name: "Show 100 more" }));
        expect(document.getElementById(toggle().getAttribute("aria-controls")!)).toContainElement(list());
    });

    it("takes the list back to its top when the filter changes, but not when more is shown", async () => {
        await show(many(230, 230));
        fireEvent.click(toggle());

        list().scrollTop = 120;
        fireEvent.click(screen.getByRole("button", { name: "Show 100 more" }));
        expect(list().scrollTop).toBe(120);

        search("Record1");
        expect(list().scrollTop).toBe(0);

        list().scrollTop = 80;
        search("");
        expect(list().scrollTop).toBe(0);
    });

    it("has a box to filter by only when open with more than 20 records", async () => {
        await show(many(20, 20));
        fireEvent.click(toggle());

        expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    });

    it("filters by the full name of a record, keeping all its fields, whatever the case", async () => {
        await show({
            ...many(21, 21),
            "com.example.awards.Nomination": { genre: "", runnerUpGenre: "" },
        });
        expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
        fireEvent.click(toggle());

        search("EXAMPLE.Awards.nomi");

        expect(fieldNames()).toEqual(["Nomination.genre", "Nomination.runnerUpGenre"]);
        expect(matches()).toHaveTextContent("1 matching record");
        expect(document.querySelectorAll(".type-references-namespace")).toHaveLength(1);
    });

    it("shows only the matching fields of a record that matches by a field", async () => {
        await show({
            ...many(21, 21),
            "com.example.Film": { genre: "", runnerUpGenre: "" },
            "com.example.Series": { RunnerUp: "" },
        });
        fireEvent.click(toggle());

        search("runnerup");

        expect(fieldNames()).toEqual(["Film.runnerUpGenre", "Series.RunnerUp"]);
        expect(matches()).toHaveTextContent("2 matching records");
        // The link to the record stays as it was.
        expect(screen.getByRole("link", { name: "Film" })).toHaveAttribute("href", "/com.example.Film");

        search("");

        expect(entries()).toHaveLength(23);
        expect(matches()).toBeEmptyDOMElement();
    });

    it("says so when nothing matches", async () => {
        await show(many(21, 21));
        fireEvent.click(toggle());

        search("sequel");

        expect(entries()).toEqual([]);
        expect(matches()).toHaveTextContent("No record or field matches \u201csequel\u201d.");
    });

    it("filters the whole list, not only what is rendered, and starts from the first step again", async () => {
        await show(many(230, 230));
        fireEvent.click(toggle());

        search("Record22");

        expect(fieldNames()).toHaveLength(10);
        expect(matches()).toHaveTextContent("10 matching records");

        search("");
        fireEvent.click(screen.getByRole("button", { name: "Show 100 more" }));
        expect(entries()).toHaveLength(200);

        search("field");

        expect(matches()).toHaveTextContent("230 matching records");
        expect(entries()).toHaveLength(100);
        expect(screen.getByRole("button", { name: "Show 100 more" })).toBeInTheDocument();
    });

    it("is closed and unfiltered again on the page of another type", async () => {
        await open(PAGE);
        await requests[0].reply(found({ references: {
            "com.example.Genre": many(30, 30),
            "com.example.Film": many(30, 30),
        } }));
        fireEvent.click(toggle());
        search("Record001");
        expect(entries()).toHaveLength(1);

        await go("/com.example.Film");

        expect(toggle()).toHaveAttribute("aria-expanded", "false");
        fireEvent.click(toggle());
        expect(filter()).toHaveValue("");
        expect(entries()).toHaveLength(30);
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
