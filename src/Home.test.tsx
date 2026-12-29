import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "./Home";
import logoMarkLight from "./assets/logo-mark-light.svg";
import logoMarkDark from "./assets/logo-mark.svg";
import { SchemaIndexContext, SchemaIndexProvider, SiteInfoContext } from "./context/data";
import { ThemeProvider } from "./context/theme";
import { createSchemaIndex, IndexEntry } from "./schema/schemaIndex";
import type { SiteInfo } from "./schema/siteInfo";
import type { NamedKind } from "./schema/types";
import { writeBreakdownOpen } from "./storage/breakdown";
import { clearRecents, readFavorites, readRecents, recordVisit, SavedPage, storageKey, toggleFavorite } from "./storage/savedPages";

const entry = (name: string): IndexEntry => (
    { fullName: `com.example.${name}`, namespace: "com.example", name, type: "record", path: `files/${name}.avsc` }
);

const names = ["Title", "Person", "Rating", ...Array.from({ length: 20 }, (_, i) => `Award${i}`)];

const page = (name: string, extra: Partial<SavedPage> = {}): SavedPage =>
    ({ fullName: `com.example.${name}`, kind: "record", ...extra });

beforeEach(() => localStorage.clear());

let url = "";

const open = (schemas = names) => {
    const Location = () => {
        const { pathname, search } = useLocation();
        url = pathname + search;
        return null;
    };
    return render(
        <ThemeProvider>
            <SchemaIndexContext value={createSchemaIndex(schemas.map(entry))}>
                <MemoryRouter>
                    <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/:item" element={null} />
                    </Routes>
                    <Location />
                </MemoryRouter>
            </SchemaIndexContext>
        </ThemeProvider>,
    );
};

const section = (name: "Favorites" | "Recently viewed") => screen.queryByRole("region", { name });

/** The names on a section's cards, from the top. */
const cards = (name: "Favorites" | "Recently viewed") =>
    within(section(name)!).getAllByRole("link").map(link => link.querySelector(".saved-name")!.textContent);

const button = (name: string) => screen.getByRole("button", { name });

/** What is announced for a section. The one for recently viewed pages outlasts its section. */
const announced = () => screen.getAllByRole("status").map(status => status.textContent).join("");

/** Presses a button as the keyboard does: it has focus when it is activated. */
const press = (name: string) => {
    button(name).focus();
    fireEvent.click(button(name));
};

describe("Home", () => {
    it("has no sections for a first-time visitor", () => {
        open();

        expect(screen.getByRole("combobox")).toHaveFocus();
        expect(screen.queryByRole("region")).not.toBeInTheDocument();
        expect(screen.queryByRole("list")).not.toBeInTheDocument();
    });

    it("lists favorites above recently viewed pages, which leave the favorites out", () => {
        ["Title", "Person", "Rating"].forEach(name => recordVisit(page(name)));
        toggleFavorite(page("Person"));

        open();

        expect(screen.getAllByRole("region")).toEqual([section("Favorites"), section("Recently viewed")]);
        expect(cards("Favorites")).toEqual(["Person"]);
        expect(cards("Recently viewed")).toEqual(["Rating", "Title"]);
    });

    it("has no recently viewed section when everything viewed is a favorite", () => {
        recordVisit(page("Title"));
        toggleFavorite(page("Title"));

        open();

        expect(section("Favorites")).toBeInTheDocument();
        expect(section("Recently viewed")).not.toBeInTheDocument();
    });

    it("shows all of the last twenty", () => {
        names.forEach(name => recordVisit(page(name)));

        open();

        expect(cards("Recently viewed")).toHaveLength(20);
    });

    it("leaves out pages whose file is gone", () => {
        [page("Gone"), page("Genre", { source: "com.example.Gone" })].forEach(gone => {
            recordVisit(gone);
            toggleFavorite(gone);
        });

        open();

        expect(screen.queryByRole("region")).not.toBeInTheDocument();
    });

    it("links a type that has its own file to it, however it was reached", () => {
        recordVisit(page("Person", { source: "com.example.Title" }));
        open();

        const link = screen.getByRole("link", { name: /Person/ });
        expect(link).toHaveAttribute("href", "/com.example.Person");
        expect(link).toHaveAttribute("title", "com.example.Person");
    });

    it("leaves a favorite out of recently viewed, whatever route either was reached by", () => {
        toggleFavorite(page("Person", { source: "com.example.Title" }));
        recordVisit(page("Person"));
        open();

        expect(cards("Favorites")).toEqual(["Person"]);
        expect(section("Recently viewed")).not.toBeInTheDocument();
    });

    it("shows one card for a type that was stored twice", () => {
        const twice = [page("Person", { source: "com.example.Title" }), page("Person")];
        localStorage.setItem(storageKey("recent"), JSON.stringify(twice));
        open();

        expect(cards("Recently viewed")).toEqual(["Person"]);
    });

    it("links a card to its page, with the source of a nested type, and keeps the buttons outside the link", () => {
        toggleFavorite(page("Genre", { source: "com.example.Title", kind: "enum" }));
        open();

        const link = within(section("Favorites")!).getByRole("link", { name: /Genre com.example enum/ });
        expect(link).toHaveAttribute("href", "/com.example.Genre?source=com.example.Title");
        expect(link).toHaveAttribute("title", "com.example.Genre, defined in com.example.Title");
        expect(within(link).queryByRole("button")).not.toBeInTheDocument();

        fireEvent.click(link);
        expect(url).toBe("/com.example.Genre?source=com.example.Title");
    });

    it("clears recently viewed pages and keeps favorites", () => {
        recordVisit(page("Title"));
        recordVisit(page("Person"));
        toggleFavorite(page("Person"));
        open();

        fireEvent.click(button("Clear recently viewed"));

        expect(section("Recently viewed")).not.toBeInTheDocument();
        expect(cards("Favorites")).toEqual(["Person"]);
        expect(readRecents()).toEqual([]);
        expect(url).toBe("/");
    });

    it("shows what another tab has visited", () => {
        open();

        act(() => {
            recordVisit(page("Rating"));
            window.dispatchEvent(new StorageEvent("storage"));
        });

        expect(cards("Recently viewed")).toEqual(["Rating"]);
    });
});

describe("the theme of the home page", () => {
    it.each([["a list of schemas", names], ["no schemas", []]])("is switched from the page, logo included, with %s", (_case, schemas) => {
        open(schemas);
        const mark = () => document.querySelector(".home-mark")!.getAttribute("src");
        expect(mark()).toBe(logoMarkLight);

        fireEvent.click(button("Switch to dark mode"));

        expect(document.documentElement).toHaveAttribute("data-theme", "dark");
        expect(mark()).toBe(logoMarkDark);

        fireEvent.click(button("Switch to light mode"));

        expect(mark()).toBe(logoMarkLight);
    });
});

describe("removing a recently viewed page", () => {
    beforeEach(() => ["Title", "Person", "Rating"].forEach(name => recordVisit(page(name))));

    it("removes only its card, without navigating, and announces it", () => {
        open();
        const remove = button("Remove Person from recently viewed");
        expect(remove.closest("a")).toBeNull();

        press("Remove Person from recently viewed");

        expect(cards("Recently viewed")).toEqual(["Rating", "Title"]);
        expect(readRecents().map(p => p.fullName)).toEqual(["com.example.Rating", "com.example.Title"]);
        expect(announced()).toBe("Person removed from recently viewed");
        expect(url).toBe("/");
    });

    it("moves focus to the card that takes its place, or to the one before the last", () => {
        open();

        press("Remove Rating from recently viewed");
        expect(button("Remove Person from recently viewed")).toHaveFocus();

        recordVisit(page("Award0"));
        press("Remove Title from recently viewed");
        expect(button("Remove Person from recently viewed")).toHaveFocus();
    });

    it("leaves the section out once the last card is gone, and still announces it", () => {
        toggleFavorite(page("Title"));
        open();

        press("Remove Rating from recently viewed");
        press("Remove Person from recently viewed");

        expect(section("Recently viewed")).not.toBeInTheDocument();
        expect(announced()).toBe("Person removed from recently viewed");
        expect(document.body).toHaveFocus();
        expect(readRecents().map(p => p.fullName)).toEqual(["com.example.Title"]);
    });

    it("is not offered on favorites", () => {
        toggleFavorite(page("Title"));
        open();

        expect(within(section("Favorites")!).queryByRole("button", { name: /recently viewed/ })).not.toBeInTheDocument();
    });
});

describe("reordering favorites", () => {
    beforeEach(() => ["Title", "Person", "Rating"].forEach(name => toggleFavorite(page(name))));

    it("cannot move the first card up or the last one down", () => {
        open();

        expect(button("Move Title up")).toBeDisabled();
        expect(button("Move Title down")).toBeEnabled();
        expect(button("Move Rating up")).toBeEnabled();
        expect(button("Move Rating down")).toBeDisabled();
    });

    it("moves a card one place, keeps focus on the pressed button and announces the position", () => {
        open();

        press("Move Title down");

        expect(cards("Favorites")).toEqual(["Person", "Title", "Rating"]);
        expect(readFavorites().map(p => p.fullName)).toEqual(["com.example.Person", "com.example.Title", "com.example.Rating"]);
        expect(button("Move Title down")).toHaveFocus();
        expect(announced()).toBe("Title moved to position 2 of 3");
        expect(url).toBe("/");
    });

    it("moves focus to the other button when the card reaches an end", () => {
        open();

        press("Move Person down");

        expect(button("Move Person down")).toBeDisabled();
        expect(button("Move Person up")).toHaveFocus();

        press("Move Person up");
        expect(button("Move Person up")).toHaveFocus();
        press("Move Person up");

        expect(cards("Favorites")).toEqual(["Person", "Title", "Rating"]);
        expect(button("Move Person down")).toHaveFocus();
        expect(announced()).toBe("Person moved to position 1 of 3");
    });

    it("passes over a favorite whose file is gone", () => {
        localStorage.clear();
        [page("Title"), page("Gone"), page("Rating")].forEach(toggleFavorite);
        open();

        press("Move Rating up");

        expect(cards("Favorites")).toEqual(["Rating", "Title"]);
        expect(announced()).toBe("Rating moved to position 1 of 2");
    });

    it("removes a card with its star, and moves focus to the next one", () => {
        recordVisit(page("Person"));
        open();

        press("Remove Person from favorites");

        expect(cards("Favorites")).toEqual(["Title", "Rating"]);
        expect(button("Remove Rating from favorites")).toHaveFocus();
        expect(cards("Recently viewed")).toEqual(["Person"]);
        expect(url).toBe("/");

        press("Remove Rating from favorites");
        press("Remove Title from favorites");

        expect(section("Favorites")).not.toBeInTheDocument();
    });
});

describe("before there is a list to check saved pages against", () => {
    beforeEach(() => ["Title", "Person"].forEach(name => {
        recordVisit(page(name));
        toggleFavorite(page(name === "Title" ? "Person" : "Title"));
    }));

    afterEach(() => vi.unstubAllGlobals());

    const stored = () => [localStorage.getItem(storageKey("recent")), localStorage.getItem(storageKey("favorites"))];

    const openWith = (reply: Promise<unknown>) => {
        vi.stubGlobal("fetch", () => reply);
        return render(<SchemaIndexProvider><MemoryRouter><Home /></MemoryRouter></SchemaIndexProvider>);
    };

    const found = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });

    it.each([
        ["is still loading", new Promise(() => undefined), () => screen.getByRole("status", { name: "Loading schema list" })],
        ["could not be loaded", Promise.resolve({ ok: false, status: 404 }), () => screen.getByRole("alert")],
        ["is empty", found({ schemas: [] }), () => screen.getByRole("heading", { name: "No schemas were found" })],
    ])("shows no saved pages and keeps them stored while the list %s", async (_case, reply, shown) => {
        const before = stored();

        await act(async () => {
            openWith(reply);
        });

        expect(shown()).toBeInTheDocument();
        expect(screen.queryByRole("region")).not.toBeInTheDocument();
        expect(screen.queryByRole("list")).not.toBeInTheDocument();
        expect(stored()).toEqual(before);
    });

    it("shows them once the list arrives, under the search box of a site with its own title", async () => {
        const before = stored();

        await act(async () => {
            openWith(found({ title: "Sky Survey", release: "1.4.2", schemas: names.map(entry) }));
        });

        expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Sky Survey");
        expect(cards("Favorites")).toEqual(["Person", "Title"]);
        expect(screen.getByText("Release 1.4.2")).toBeInTheDocument();
        expect(stored()).toEqual(before);
    });
});

/** Puts `count` schemas in each namespace given, as the kind given. */
const catalog = (parts: [namespace: string, count: number, kind?: NamedKind][]) => parts.flatMap(
    ([namespace, count, kind = "record"], part) => Array.from({ length: count }, (_, i): IndexEntry => {
        const name = `Star${part}x${i}`;
        return { fullName: `${namespace}.${name}`, namespace, name, type: kind, path: `${name}.avsc` };
    }),
);

/** Namespaces that are a group each, with the sizes given. */
const groupsOf = (...sizes: number[]) => catalog(sizes.map((size, i) => [`org.sky.group${i}`, size]));

const openCatalog = (entries: IndexEntry[], site: SiteInfo = {}) => render(
    <SiteInfoContext value={site}>
        <SchemaIndexContext value={createSchemaIndex(entries)}>
            <MemoryRouter><Home /></MemoryRouter>
        </SchemaIndexContext>
    </SiteInfoContext>,
);

describe("the summary of the catalog", () => {
    const items = () => Array.from(document.querySelectorAll(".home-strip-items > span"), item => item.textContent);

    const rows = () => screen.queryAllByRole("listitem").map(row => row.textContent);

    const barWidths = () => Array.from(document.querySelectorAll<HTMLElement>(".breakdown-bar"), bar => bar.style.width);

    it("counts schemas, kinds, namespaces and namespace groups", () => {
        openCatalog(catalog([
            ["org.sky.stars.variable", 3],
            ["org.sky.stars.binary", 2, "enum"],
            ["org.sky.planets", 2, "fixed"],
        ]));

        expect(items()).toEqual([
            "7 schemas", "3 records / 2 enums / 2 fixed", "3 namespaces", "2 namespace groups", "Hide breakdown",
        ]);
    });

    it("uses the singular for one of anything", () => {
        openCatalog(catalog([["org.sky.stars", 1]]));

        expect(items()).toEqual(["1 schema", "1 record", "1 namespace"]);
    });

    it("leaves out kinds there are none of, and groups when there are as many as namespaces", () => {
        openCatalog(catalog([["org.sky.stars", 1, "enum"], ["org.sky.planets", 1, "fixed"]]));

        expect(items()).toEqual(["2 schemas", "1 enum / 1 fixed", "2 namespaces", "Hide breakdown"]);
    });

    it("counts one group that holds several namespaces, and has no button to break it down", () => {
        openCatalog(catalog([["org.sky.stars.a", 1], ["org.sky.stars.b", 1], ["org.sky.stars", 1]]));

        expect(items()).toEqual(["3 schemas", "3 records", "3 namespaces", "1 namespace group"]);
        expect(screen.queryByRole("button", { name: /breakdown/ })).not.toBeInTheDocument();
        expect(screen.queryByRole("list")).not.toBeInTheDocument();
    });

    it("opens and closes the breakdown with a button that says which it does", () => {
        openCatalog(groupsOf(2, 1));
        fireEvent.click(button("Hide breakdown"));
        const toggle = button("View breakdown");
        const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!;
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        expect(panel).toBeEmptyDOMElement();

        fireEvent.click(toggle);

        expect(toggle).toHaveAccessibleName("Hide breakdown");
        expect(toggle).toHaveAttribute("aria-expanded", "true");
        expect(within(panel).getByRole("list")).toBeInTheDocument();

        fireEvent.click(toggle);

        expect(toggle).toHaveAccessibleName("View breakdown");
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        expect(panel).toBeEmptyDOMElement();
    });

    it("gives each group its share, count and a bar against the largest", () => {
        openCatalog(catalog([["org.sky.stars.variable", 4], ["org.sky.stars.binary", 4], ["org.sky.planets", 2]]));

        expect(screen.getByRole("heading", { level: 2, name: "Schemas by namespace group" })).toBeInTheDocument();
        expect(rows()).toEqual(["org.sky.stars 80% 8", "org.sky.planets 20% 2"]);
        expect(barWidths()).toEqual(["100%", "25%"]);
        expect(screen.getByText("org.sky.stars")).toHaveAttribute("title", "org.sky.stars");
    });

    it("speaks of namespaces when no group holds more than one", () => {
        openCatalog(groupsOf(2, 1));

        expect(screen.getByRole("heading", { level: 2, name: "Schemas by namespace" })).toBeInTheDocument();
    });

    it("lists eight groups in full", () => {
        openCatalog(groupsOf(8, 7, 6, 5, 4, 3, 2, 1));

        expect(rows()).toHaveLength(8);
        expect(screen.queryByText(/other group/)).not.toBeInTheDocument();
    });

    it("lists the top six of more than eight groups, and sums up the rest", () => {
        openCatalog(groupsOf(9, 8, 7, 6, 5, 4, 3, 2, 1));

        expect(rows()).toHaveLength(6);
        expect(rows()[5]).toBe("org.sky.group5 9% 4");
        expect(screen.getByText("+3 other groups, 6 schemas")).toBeInTheDocument();
    });

    /** Namespaces org.sky.group0 and up, pinned by number. */
    const pins = (...numbers: number[]) => ({ groups: numbers.map(number => `org.sky.group${number}`) });

    it("lists a small pinned group first, and measures the bars against the largest listed", () => {
        openCatalog(groupsOf(8, 4, 2), pins(2));

        expect(rows()).toEqual(["org.sky.group2 14% 2", "org.sky.group0 57% 8", "org.sky.group1 29% 4"]);
        expect(barWidths()).toEqual(["25%", "100%", "50%"]);
    });

    it("lists every group of eight, pinned ones first", () => {
        openCatalog(groupsOf(8, 7, 6, 5, 4, 3, 2, 1), pins(7, 6));

        expect(rows()).toHaveLength(8);
        expect(rows().slice(0, 3)).toEqual(["org.sky.group7 3% 1", "org.sky.group6 6% 2", "org.sky.group0 22% 8"]);
    });

    it("makes up six rows with the largest of the others after the pinned groups", () => {
        openCatalog(groupsOf(9, 8, 7, 6, 5, 4, 3, 2, 1), pins(8, 7));

        expect(rows().map(row => row!.split(" ")[0])).toEqual(
            [8, 7, 0, 1, 2, 3].map(number => `org.sky.group${number}`),
        );
        expect(screen.getByText("+3 other groups, 12 schemas")).toBeInTheDocument();
    });

    it("lists all pinned groups when there are six or more, and no others", () => {
        openCatalog(groupsOf(9, 8, 7, 6, 5, 4, 3, 2, 1), pins(2, 3, 4, 5, 6, 7, 8));

        expect(rows().map(row => row!.split(" ")[0])).toEqual(
            [2, 3, 4, 5, 6, 7, 8].map(number => `org.sky.group${number}`),
        );
        // The largest group of all is not listed, so the largest one that is fills its row.
        expect(barWidths()[0]).toBe("100%");
        expect(screen.getByText("+2 other groups, 17 schemas")).toBeInTheDocument();
    });

    it("counts a pinned group, and has no breakdown when the pins make everything one group", () => {
        openCatalog(groupsOf(2, 1), { groups: ["org.sky"] });

        expect(items()).toEqual(["3 schemas", "3 records", "2 namespaces", "1 namespace group"]);
        expect(screen.queryByRole("list")).not.toBeInTheDocument();
    });

    it("is not shown when there are no schemas", () => {
        openCatalog([]);

        expect(screen.queryByText(/schemas?$/)).not.toBeInTheDocument();
        expect(document.querySelector(".home-dock")).not.toBeInTheDocument();
    });
});

describe("whether the breakdown is open", () => {
    const schemas = groupsOf(2, 1);
    const saved: SavedPage = { fullName: "org.sky.group0.Star0x0", kind: "record" };
    const gone: SavedPage = { fullName: "org.sky.group0.Gone", kind: "record" };

    /** A new visit to the home page, as after opening a schema and coming back, or a reload. */
    const visit = (entries = schemas) => {
        cleanup();
        openCatalog(entries);
    };

    const isOpen = () => {
        const expanded = screen.getByRole("button", { name: /breakdown/ }).getAttribute("aria-expanded") === "true";
        expect(!!screen.queryByRole("heading", { name: /^Schemas by/ })).toBe(expanded);
        return expanded;
    };

    const press = () => fireEvent.click(screen.getByRole("button", { name: /breakdown/ }));

    const stored = () => localStorage.getItem(storageKey("breakdown"));

    const scrollIntoView = vi.fn();

    beforeEach(() => {
        scrollIntoView.mockClear();
        // jsdom has none. With no stylesheet either, the summary counts as an ordinary part of the page.
        Element.prototype.scrollIntoView = scrollIntoView;
    });

    afterEach(() => {
        delete (Element.prototype as Partial<Element>).scrollIntoView;
        vi.restoreAllMocks();
    });

    it("is open on a first visit, which stores nothing and leaves the search box the focus", () => {
        visit();

        expect(isOpen()).toBe(true);
        expect(stored()).toBeNull();
        expect(screen.getByRole("combobox")).toHaveFocus();
        expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it.each([["a recently viewed page", recordVisit], ["a favorite", toggleFavorite]])(
        "starts closed for a visitor with %s", (_case, save) => {
            save(saved);
            visit();

            expect(isOpen()).toBe(false);
            expect(stored()).toBeNull();
        });

    it("stays as such a visitor last left it", () => {
        recordVisit(saved);
        visit();

        press();
        expect(stored()).toBe("open");
        visit();
        expect(isOpen()).toBe(true);

        press();
        expect(stored()).toBe("closed");
        visit();
        expect(isOpen()).toBe(false);
    });

    it("is closed when a first-time visitor comes back from a schema", () => {
        visit();
        recordVisit(saved);
        visit();

        expect(isOpen()).toBe(false);
    });

    it.each(["open", "closed"])("opens with no saved pages although it was left %s, and a press is not stored", left => {
        localStorage.setItem(storageKey("breakdown"), left);
        visit();
        expect(isOpen()).toBe(true);

        press();

        expect(isOpen()).toBe(false);
        expect(stored()).toBe(left);
        visit();
        expect(isOpen()).toBe(true);
    });

    it("counts saved pages whose file is gone as none", () => {
        recordVisit(gone);
        toggleFavorite(gone);
        visit();

        expect(isOpen()).toBe(true);
        press();
        expect(stored()).toBeNull();
    });

    it("does not move when the saved pages are cleared, and a press is then not stored", () => {
        recordVisit(saved);
        visit();

        fireEvent.click(button("Clear recently viewed"));

        expect(isOpen()).toBe(false);
        press();
        expect(isOpen()).toBe(true);
        expect(stored()).toBeNull();
    });

    it("does not move when the last favorite is removed", () => {
        toggleFavorite(saved);
        visit();

        fireEvent.click(button("Remove Star0x0 from favorites"));

        expect(isOpen()).toBe(false);
    });

    it("does not move when another tab visits a page, and a press is then stored", () => {
        visit();

        act(() => {
            recordVisit(saved);
            window.dispatchEvent(new StorageEvent("storage"));
        });

        expect(isOpen()).toBe(true);
        press();
        expect(stored()).toBe("closed");
    });

    it("scrolls to the summary only when a press opens it", () => {
        recordVisit(saved);
        localStorage.setItem(storageKey("breakdown"), "open");
        visit();
        expect(scrollIntoView).not.toHaveBeenCalled();

        press();
        expect(scrollIntoView).not.toHaveBeenCalled();

        press();
        expect(scrollIntoView).toHaveBeenCalledTimes(1);
    });

    it.each(["", "true", "OPEN", "{\"open\":true}"])("takes a stored %j as closed", value => {
        recordVisit(saved);
        localStorage.setItem(storageKey("breakdown"), value);
        visit();

        expect(isOpen()).toBe(false);
    });

    it("is kept until the page is closed when storage is blocked", () => {
        vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
            throw new DOMException("blocked", "SecurityError");
        });
        visit();
        expect(isOpen()).toBe(true);
        press();
        expect(isOpen()).toBe(false);

        recordVisit(saved);
        visit();
        expect(isOpen()).toBe(false);
        press();
        visit();
        expect(isOpen()).toBe(true);

        // What was kept in memory goes once it can be stored, so it does not reach the tests after this one.
        vi.restoreAllMocks();
        writeBreakdownOpen(false);
        clearRecents();
    });

    it("still opens and closes when storage is full", () => {
        recordVisit(saved);
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new DOMException("full", "QuotaExceededError");
        });
        visit();

        press();

        expect(isOpen()).toBe(true);
        vi.restoreAllMocks();
        writeBreakdownOpen(false);
    });

    it("has nothing to open with only one group, on a first visit or when it was left open", () => {
        const one = groupsOf(3);
        const nothing = () => {
            expect(screen.queryByRole("button", { name: /breakdown/ })).not.toBeInTheDocument();
            expect(screen.queryByRole("heading", { name: /^Schemas by/ })).not.toBeInTheDocument();
        };

        visit(one);
        nothing();

        recordVisit(saved);
        localStorage.setItem(storageKey("breakdown"), "open");
        visit(one);
        nothing();
    });
});
