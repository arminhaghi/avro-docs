import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it, vi } from "vitest";
import styles from "../App.css?raw";
import { SchemaIndexContext } from "../context/data";
import { createSchemaIndex, IndexEntry } from "../schema/schemaIndex";
import AppLayout from "./AppLayout";

const entry = (name: string): IndexEntry => (
    { fullName: `com.example.${name}`, namespace: "com.example", name, type: "record", path: `${name}.avsc` }
);

const open = () => {
    render(
        <SchemaIndexContext value={createSchemaIndex([entry("Title"), entry("Genre")])}>
            <MemoryRouter initialEntries={["/com.example.Title"]}>
                <Routes>
                    <Route path="/:item" element={<AppLayout>Page</AppLayout>} />
                </Routes>
            </MemoryRouter>
        </SchemaIndexContext>,
    );
    return screen.getByRole("button", { name: "Browse schemas" });
};

const closeButton = () => screen.getByRole("button", { name: "Close schema list" });

describe("schema drawer", () => {
    it("takes nothing from the focus on first render", () => {
        open();

        expect(document.body).toHaveFocus();
    });

    // On desktop the drawer is never opened, but the links still report that it closed.
    it("leaves the focus alone when a link is followed and the drawer was not open", async () => {
        const toggle = open();

        await act(async () => {
            fireEvent.click(screen.getByRole("link", { name: "Genre" }));
        });

        expect(toggle).not.toHaveFocus();
    });

    it.each([
        ["Escape", () => fireEvent.keyDown(window, { key: "Escape" })],
        ["the close button", () => fireEvent.click(closeButton())],
        ["the backdrop", () => fireEvent.click(document.querySelector(".sidebar-backdrop")!)],
        ["a link", () => fireEvent.click(screen.getByRole("link", { name: "Genre" }))],
    ])("takes the focus when it opens, and gives it back when closed by %s", async (_how, close) => {
        const toggle = open();

        fireEvent.click(toggle);
        expect(closeButton()).toHaveFocus();
        const focus = vi.spyOn(toggle, "focus");

        await act(async () => {
            close();
        });

        expect(toggle).toHaveFocus();
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    });

    // jsdom applies no media query, so this reads the rules.
    it("is hidden while closed on narrow screens, but only once it has slid out", () => {
        const narrow = /@media \(max-width: 1023px\) \{\n([\s\S]*?)\n\}/.exec(styles)![1];
        const rule = (selector: string) => narrow.split(`  ${selector} {`)[1].split("}")[0];

        expect(rule(".schema-sidebar")).toContain("visibility: hidden;");
        expect(rule(".schema-sidebar")).toContain("transition: transform 0.2s ease, visibility 0s linear 0.2s;");
        expect(rule(".schema-sidebar.is-mobile-open")).toContain("visibility: visible;");
        expect(rule(".schema-sidebar.is-mobile-open")).toContain("transition: transform 0.2s ease;");
    });
});
