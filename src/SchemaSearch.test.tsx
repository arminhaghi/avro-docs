import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { describe, expect, it, vi } from "vitest";
import styles from "./App.css?raw";
import Home from "./Home";
import AppHeader from "./components/AppHeader";
import { SchemaIndexContext } from "./context/data";
import { createSchemaIndex, IndexEntry } from "./schema/schemaIndex";
import { resolveColour } from "./testing/cssVariables";
import { contrast } from "./utils/contrast";

const entry = (namespace: string, name: string): IndexEntry => (
    { fullName: `${namespace}.${name}`, namespace, name, type: "record", path: `${name}.avsc` }
);

const index = createSchemaIndex([
    entry("com.example.movies", "Movie"),
    entry("com.example.movies", "Trailer"),
    entry("com.example.people", "Actor"),
    entry("com.example.people", "Producer"),
]);

const keys = { Enter: 13, ArrowDown: 40, Escape: 27 };

/** The search box of the home page, or of the header of a page at `path`, and the path it leads to. */
const open = (box: "home" | "header", path = "/") => {
    let pathname = path;
    const Probe = () => {
        pathname = useLocation().pathname;
        return null;
    };
    render(
        <SchemaIndexContext value={index}>
            <MemoryRouter initialEntries={[path]}>
                {/* The header reads the open type from the route, which is the path without its slash. */}
                <Routes>
                    <Route path="/:item?" element={<>{box === "home" ? <Home /> : <AppHeader />}<Probe /></>} />
                </Routes>
            </MemoryRouter>
        </SchemaIndexContext>,
    );

    const input = () => screen.getByRole<HTMLInputElement>("combobox");
    // antd closes its list in a later task.
    const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 20)));

    return {
        path: () => pathname,
        input,
        type: async (text: string) => {
            await act(async () => {
                fireEvent.change(input(), { target: { value: text } });
            });
        },
        press: async (key: keyof typeof keys) => {
            await act(async () => {
                fireEvent.keyDown(input(), { key, keyCode: keys[key], which: keys[key] });
                fireEvent.keyUp(input(), { key, keyCode: keys[key], which: keys[key] });
            });
            await settle();
        },
    };
};

/** The headings and names in the list, from the top. */
const listed = () => Array.from(document.querySelectorAll(".ant-select-item"), item =>
    item.querySelector(".search-option-name")?.textContent ?? item.textContent);

/** The name in the option that the arrow keys and Enter act on. */
const highlighted = () => {
    const active = document.querySelector(".ant-select-item-option-active");
    return active?.querySelector(".search-option-name")?.textContent ?? active?.textContent;
};

describe.each([
    ["home page", "home", "/"],
    ["header on the home route", "header", "/"],
    ["header on a schema page", "header", "/com.example.movies.Movie"],
] as const)("search box on the %s", (_case, box, start) => {
    it("has an accessible name", () => {
        open(box, start);

        expect(screen.getByRole("combobox", { name: "Search for a schema" })).toBeInTheDocument();
    });

    // "u" is also how "undefined" starts, which antd compares with the value of everything in its list.
    it.each([
        ["Trail", "Trailer", "/com.example.movies.Trailer"],
        ["people", "Actor", "/com.example.people.Actor"],
        ["u", "Producer", "/com.example.people.Producer"],
        ["com.example.p", "Actor", "/com.example.people.Actor"],
    ])("opens the first match of %s on Enter", async (query, name, expected) => {
        const search = open(box, start);

        await search.type(query);
        expect(highlighted()).toBe(name);
        await search.press("Enter");

        expect(search.path()).toBe(expected);
        expect(search.input()).toHaveValue("");
    });

    // Headings that shared a React key would be left behind as the list narrows.
    it("lists only the headings of the matches", async () => {
        const errors = vi.spyOn(console, "error");
        const search = open(box, start);

        await search.type("o");
        await search.type("people");

        expect(listed()).toEqual(["com.example.people", "Actor", "Producer"]);
        // What the stylesheet darkens the headings by.
        expect(document.querySelector(".schema-search-popup .ant-select-item-group")).toHaveTextContent("com.example.people");
        expect(errors).not.toHaveBeenCalled();
        errors.mockRestore();
    });

    it("stays where it is on Enter with an empty box", async () => {
        const search = open(box, start);

        // The first press opens the list, the second would choose from it.
        await search.press("Enter");
        await search.press("Enter");

        expect(search.path()).toBe(start);
    });

    it("stays where it is on Enter once the query is deleted", async () => {
        const search = open(box, start);

        await search.type("Trail");
        await search.type("");
        await search.press("Enter");

        expect(search.path()).toBe(start);
    });

    it("stays where it is on Enter when nothing matches", async () => {
        const search = open(box, start);

        await search.type("Planetarium");
        expect(screen.getByText("No matching schemas")).toBeInTheDocument();
        await search.press("Enter");

        expect(search.path()).toBe(start);
    });

    it("forgets the query when the list is closed", async () => {
        const search = open(box, start);

        await search.type("Trail");
        await search.press("Escape");
        expect(search.input()).toHaveValue("");
        await search.press("Enter");
        await search.press("Enter");

        expect(search.path()).toBe(start);
    });

    it("moves down from the first match with the arrow key", async () => {
        const search = open(box, start);

        await search.type("people");
        await search.press("ArrowDown");
        await search.press("Enter");

        expect(search.path()).toBe("/com.example.people.Producer");
    });
});

describe("header search box", () => {
    // jsdom does not apply the stylesheet, so this reads its rules, and the popup's background is antd's.
    it("says that nothing matches in a colour that can be read in both themes", async () => {
        const search = open("header");

        await search.type("Planetarium");

        const message = screen.getByText("No matching schemas");
        expect(message).toHaveClass("schema-search-empty");
        expect(message).not.toHaveAttribute("style");
        const colour = /\n\.schema-search-empty \{\s*color: (var\(--[a-z-]+\));/.exec(styles)![1];
        expect(contrast(resolveColour(colour, "light"), "#ffffff")).toBeGreaterThanOrEqual(4.5);
        expect(contrast(resolveColour(colour, "dark"), "#1e293b")).toBeGreaterThanOrEqual(4.5);
    });

    it("clears the query and leaves the schema page with the clear button", async () => {
        const search = open("header", "/com.example.movies.Movie");

        await search.type("Trail");
        await act(async () => {
            const clear = screen.getByRole("button", { name: "Clear" });
            fireEvent.mouseDown(clear);
            fireEvent.click(clear);
        });

        expect(search.path()).toBe("/");
        expect(search.input()).toHaveValue("");
    });

    it("does not show a raw full name for a nested type", () => {
        const search = open("header", "/com.example.movies.NestedType");

        expect(search.input()).toHaveValue("");
        expect(screen.queryByText("com.example.movies.NestedType")).not.toBeInTheDocument();
    });

    it("focuses on / outside editable fields and on Cmd/Ctrl+K", () => {
        const search = open("header", "/com.example.movies.Movie");

        expect(search.input()).not.toHaveFocus();
        fireEvent.keyDown(document.body, { key: "/" });
        expect(search.input()).toHaveFocus();

        search.input().blur();
        expect(search.input()).not.toHaveFocus();
        fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
        expect(search.input()).toHaveFocus();
    });
});
