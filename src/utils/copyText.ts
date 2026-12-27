/** Copies text using the Clipboard API, falling back to execCommand for plain-HTTP origins. */
export async function copyText(text: string): Promise<void> {
    if (navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return;
        } catch {
            // Fall through to execCommand fallback below.
        }
    }

    const focused = document.activeElement;
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.readOnly = true;
    textarea.setAttribute("aria-hidden", "true");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    try {
        textarea.focus();
        textarea.select();
        textarea.setSelectionRange(0, text.length);
        const copied = typeof document.execCommand === "function" && document.execCommand("copy");
        if (!copied) {
            throw new Error("Clipboard copy failed");
        }
    } finally {
        textarea.remove();
        // Removing the textarea leaves focus on the body, and a keyboard user would lose their place.
        if (focused instanceof HTMLElement) {
            focused.focus({ preventScroll: true });
        }
    }
}
