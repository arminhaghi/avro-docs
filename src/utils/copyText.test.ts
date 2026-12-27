import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "./copyText";

const originalExecCommand = document.execCommand;

afterEach(() => {
    Reflect.deleteProperty(navigator, "clipboard");
    document.execCommand = originalExecCommand;
    vi.restoreAllMocks();
});

describe("copyText", () => {
    it("uses navigator.clipboard.writeText when available", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
        const execCommand = vi.fn();
        document.execCommand = execCommand;

        await copyText("hello");

        expect(writeText).toHaveBeenCalledWith("hello");
        expect(execCommand).not.toHaveBeenCalled();
    });

    it("falls back to execCommand when navigator.clipboard is missing", async () => {
        const execCommand = vi.fn(() => true);
        document.execCommand = execCommand;

        await copyText("plain-http");

        expect(execCommand).toHaveBeenCalledWith("copy");
        expect(document.querySelector("textarea")).toBeNull();
    });

    it("falls back to execCommand when navigator.clipboard.writeText rejects", async () => {
        const writeText = vi.fn().mockRejectedValue(new Error("denied"));
        Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
        const execCommand = vi.fn(() => true);
        document.execCommand = execCommand;

        await copyText("fallback");

        expect(writeText).toHaveBeenCalledWith("fallback");
        expect(execCommand).toHaveBeenCalledWith("copy");
    });

    it.each([["succeeds", true], ["fails", false]])("gives focus back when the fallback %s", async (_how, copied) => {
        const button = document.body.appendChild(document.createElement("button"));
        button.focus();
        const focus = vi.spyOn(button, "focus");
        document.execCommand = vi.fn(() => copied);

        await copyText("text").catch(() => undefined);

        expect(button).toHaveFocus();
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        button.remove();
    });

    it("throws when both clipboard API and execCommand fail", async () => {
        const writeText = vi.fn().mockRejectedValue(new Error("denied"));
        Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
        document.execCommand = vi.fn(() => false);

        await expect(copyText("nope")).rejects.toThrow("Clipboard copy failed");
        expect(document.querySelector("textarea")).toBeNull();
    });
});
