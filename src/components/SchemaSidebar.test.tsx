import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { SchemaIndexContext } from "../context/data";
import { createSchemaIndex, IndexEntry } from "../schema/schemaIndex";
import SchemaSidebar from "./SchemaSidebar";

const entry = (namespace: string, name: string, type: IndexEntry["type"] = "record"): IndexEntry => (
    { fullName: `${namespace}.${name}`, namespace, name, type, path: `${name}.avsc` }
);

const smallIndex = createSchemaIndex([
    entry("com.example.movies", "Title", "record"),
    entry("com.example.movies", "Genre", "enum"),
    entry("com.example.common", "Sha256", "fixed"),
]);

const renderSidebar = (
    path: string,
    index = smallIndex,
    overrides: Partial<Parameters<typeof SchemaSidebar>[0]> = {},
) => {
    const props = {
        mobileOpen: false,
        onMobileClose: vi.fn(),
        collapsed: false,
        onToggleCollapsed: vi.fn(),
        ...overrides,
    };
    render(
        <SchemaIndexContext value={index}>
            <MemoryRouter initialEntries={[path]}>
                <Routes>
                    <Route path="/:item" element={<SchemaSidebar {...props} />} />
                </Routes>
            </MemoryRouter>
        </SchemaIndexContext>,
    );
    return props;
};

describe("SchemaSidebar", () => {
    it("strips the common namespace prefix and highlights the active type", () => {
        renderSidebar("/com.example.movies.Title");

        expect(screen.getByText("com.example.*")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /movies/ })).toHaveAttribute("aria-expanded", "true");
        expect(screen.getByRole("button", { name: /common/ })).toHaveAttribute("aria-expanded", "true");
        expect(screen.getByRole("link", { name: "Title" })).toHaveAttribute("aria-current", "page");
        expect(screen.getByRole("link", { name: "Genre" })).not.toHaveAttribute("aria-current");
    });

    it("highlights the parent top-level schema when viewing a nested type", () => {
        renderSidebar("/com.example.movies.Season?source=com.example.movies.Title");

        expect(screen.getByRole("link", { name: "Title" })).toHaveAttribute("aria-current", "page");
    });

    it("filters schemas by name, namespace, or kind and highlights matches", () => {
        renderSidebar("/com.example.movies.Title");

        fireEvent.change(screen.getByRole("searchbox", { name: "Filter schemas" }), { target: { value: "sha" } });

        expect(screen.getByRole("link", { name: "Sha256" })).toBeInTheDocument();
        expect(document.querySelector(".sidebar-match")).toHaveTextContent("Sha");
        expect(screen.queryByRole("link", { name: "Title" })).not.toBeInTheDocument();
        expect(screen.getByText("1 of 3")).toBeInTheDocument();

        fireEvent.change(screen.getByRole("searchbox", { name: "Filter schemas" }), { target: { value: "" } });
        fireEvent.click(screen.getByRole("button", { name: "Enum" }));

        expect(screen.getByRole("link", { name: "Genre" })).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Title" })).not.toBeInTheDocument();
    });

    it("toggles individual namespace groups and Expand all / Collapse all", () => {
        renderSidebar("/com.example.movies.Title");

        fireEvent.click(screen.getByRole("button", { name: "Collapse all" }));
        expect(screen.queryByRole("link", { name: "Title" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Expand all" })).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: /movies/ }));
        expect(screen.getByRole("link", { name: "Title" })).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Sha256" })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
        expect(screen.getByRole("link", { name: "Sha256" })).toBeInTheDocument();
    });

    it("starts large catalogs collapsed except the active namespace and paginates large groups", () => {
        const entries: IndexEntry[] = [
            entry("com.example.other", "OtherSchema", "record"),
            ...Array.from({ length: 120 }, (_, i) =>
                entry("com.example.big", `Schema${String(i).padStart(3, "0")}`, "record"),
            ),
        ];
        const largeIndex = createSchemaIndex(entries);

        renderSidebar("/com.example.big.Schema090", largeIndex);

        // Non-active namespace starts collapsed.
        expect(screen.getByRole("button", { name: /other/ })).toHaveAttribute("aria-expanded", "false");
        expect(screen.queryByRole("link", { name: "OtherSchema" })).not.toBeInTheDocument();

        // Active namespace starts open and auto-expands past the active schema at index 90.
        expect(screen.getByRole("button", { name: /big/ })).toHaveAttribute("aria-expanded", "true");
        expect(screen.getByRole("link", { name: "Schema090" })).toHaveAttribute("aria-current", "page");
        expect(screen.queryByRole("link", { name: "Schema119" })).not.toBeInTheDocument();

        // Clicking show more reveals the remaining entries.
        fireEvent.click(screen.getByRole("button", { name: /Show 20 more/ }));
        expect(screen.getByRole("link", { name: "Schema119" })).toBeInTheDocument();
    });

    it("paginates a large group at 50 items when the active schema is outside it", () => {
        const entries = Array.from({ length: 120 }, (_, i) =>
            entry("com.example.big", `Item${String(i).padStart(3, "0")}`, "record"),
        );
        renderSidebar("/com.example.big.Item000", createSchemaIndex(entries));

        expect(screen.getByRole("link", { name: "Item049" })).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Item050" })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /Show 70 more \(70 left\)/ }));
        expect(screen.getByRole("link", { name: "Item119" })).toBeInTheDocument();
    });

    it("calls onToggleCollapsed and closes mobile drawer on Escape or link click", () => {
        const props = renderSidebar("/com.example.movies.Title", smallIndex, { mobileOpen: true });

        fireEvent.click(screen.getByRole("button", { name: "Collapse schema list" }));
        expect(props.onToggleCollapsed).toHaveBeenCalledTimes(1);

        fireEvent.keyDown(window, { key: "Escape" });
        expect(props.onMobileClose).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("link", { name: "Genre" }));
        expect(props.onMobileClose).toHaveBeenCalledTimes(2);
    });
});
