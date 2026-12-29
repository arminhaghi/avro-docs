import { describe, expect, it } from "vitest";
import { resolveColour } from "./testing/cssVariables";
import { darkTheme, lightTheme } from "./themes";
import { contrast } from "./utils/contrast";

// antd takes real colour values, so the ones it shares with the stylesheet are written in both.
describe("antd's dark theme", () => {
    it.each([
        ["colorBgLayout", "--page-bg"],
        ["colorBgContainer", "--surface"],
        ["colorBorder", "--surface-border"],
        ["colorBorderSecondary", "--surface-border"],
        ["colorLink", "--accent"],
    ] as const)("has the %s of %s", (token, variable) => {
        expect(darkTheme.token?.[token]).toBe(resolveColour(`var(${variable})`, "dark"));
    });
});

describe("antd's light theme", () => {
    it("has the colorBgLayout of --home-bg, so that the home page is the grey of the type pages", () => {
        expect(lightTheme.token?.colorBgLayout).toBe(resolveColour("var(--home-bg)", "light"));
    });
});

describe("the light home page", () => {
    // Text and the icons of buttons. The star is left out: a filled mark needs only 3:1.
    it.each([
        ["--home-heading", ["--home-bg", "--home-card-bg"]],
        ["--home-muted", ["--home-bg", "--home-card-bg"]],
        ["--home-note", ["--home-bg"]],
        ["--home-button-text", ["--home-card-bg"]],
        ["--home-button-hover-text", ["--home-button-hover-bg"]],
        ["--home-toggle-text", ["--home-bg", "--home-button-hover-bg"]],
        ["--home-footer-text", ["--home-bg"]],
        ["--home-footer-link", ["--home-bg"]],
    ])("has %s readable on what is behind it", (text, backgrounds) => {
        const colour = (variable: string) => resolveColour(`var(${variable})`, "light");
        for (const background of backgrounds) {
            expect(contrast(colour(text), colour(background)), background).toBeGreaterThanOrEqual(4.5);
        }
    });
});

describe.each(["light", "dark"] as const)("the %s summary of the catalog", mode => {
    it.each([
        ["--header-text", ["--navy"]],
        ["--home-heading", ["--home-breakdown-bg", "--home-bar-bg"]],
        ["--home-muted", ["--home-breakdown-bg", "--home-bar-bg"]],
    ])("has %s readable on what is behind it", (text, backgrounds) => {
        const colour = (variable: string) => resolveColour(`var(${variable})`, mode);
        for (const background of backgrounds) {
            expect(contrast(colour(text), colour(background)), background).toBeGreaterThanOrEqual(4.5);
        }
    });
});
