import { describe, expect, it } from "vitest";
import { resolveColour } from "./testing/cssVariables";
import { darkTheme } from "./themes";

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
