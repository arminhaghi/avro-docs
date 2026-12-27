import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AppHeader from "../components/AppHeader";
import { ThemeProvider, themeStorageKey } from "./theme";

const realMatchMedia = window.matchMedia;

function mockSystemDark(matches: boolean) {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("dark") ? matches : false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
    }));
}

beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
    mockSystemDark(false);
});

afterEach(() => {
    window.matchMedia = realMatchMedia;
    vi.restoreAllMocks();
});

const renderHeader = () => render(
    <ThemeProvider>
        <MemoryRouter>
            <AppHeader />
        </MemoryRouter>
    </ThemeProvider>,
);

describe("ThemeProvider and header toggle", () => {
    it("defaults to light mode when no preference or dark OS theme is set", () => {
        renderHeader();

        expect(document.documentElement.dataset.theme).toBe("light");
        expect(screen.getByRole("button", { name: "Switch to dark mode" })).toHaveAttribute("aria-pressed", "false");
    });

    it("follows prefers-color-scheme: dark when no preference is stored", () => {
        mockSystemDark(true);
        renderHeader();

        expect(document.documentElement.dataset.theme).toBe("dark");
        expect(screen.getByRole("button", { name: "Switch to light mode" })).toHaveAttribute("aria-pressed", "true");
    });

    it("toggles mode, persists to localStorage, and updates data-theme", () => {
        renderHeader();

        fireEvent.click(screen.getByRole("button", { name: "Switch to dark mode" }));

        expect(document.documentElement.dataset.theme).toBe("dark");
        expect(localStorage.getItem(themeStorageKey())).toBe("dark");
        expect(screen.getByRole("button", { name: "Switch to light mode" })).toHaveAttribute("aria-pressed", "true");

        fireEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));

        expect(document.documentElement.dataset.theme).toBe("light");
        expect(localStorage.getItem(themeStorageKey())).toBe("light");
    });
});
