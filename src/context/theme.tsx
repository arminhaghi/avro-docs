import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useState, type JSX, type ReactNode } from "react";

export type ThemeMode = "light" | "dark";

export interface ThemeContextValue {
    mode: ThemeMode;
    toggle: () => void;
}

/** Default stays light so standalone component tests render in light mode. */
export const ThemeContext = createContext<ThemeContextValue>({
    mode: "light",
    toggle: () => undefined,
});

export function useTheme(): ThemeContextValue {
    return use(ThemeContext);
}

/** Scoped by the app's base path, matching savedPages.ts. */
export function themeStorageKey(): string {
    return `avro-docs:${new URL(import.meta.env.BASE_URL, window.location.href).pathname}:theme`;
}

function readStoredTheme(): ThemeMode | null {
    try {
        const value = window.localStorage.getItem(themeStorageKey());
        return value === "dark" || value === "light" ? value : null;
    } catch {
        return null;
    }
}

function writeStoredTheme(mode: ThemeMode): void {
    try {
        window.localStorage.setItem(themeStorageKey(), mode);
    } catch {
        // Storage may be blocked or full; ignore.
    }
}

function readSystemDark(): boolean {
    if (typeof window.matchMedia !== "function") {
        return false;
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function ThemeProvider({ children }: { children: ReactNode }): JSX.Element {
    const [preference, setPreference] = useState<ThemeMode | null>(readStoredTheme);
    const [systemDark, setSystemDark] = useState<boolean>(readSystemDark);

    useEffect(() => {
        if (typeof window.matchMedia !== "function") {
            return;
        }
        const media = window.matchMedia("(prefers-color-scheme: dark)");
        const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
        media.addEventListener("change", onChange);
        return () => media.removeEventListener("change", onChange);
    }, []);

    useEffect(() => {
        const onStorage = (event: StorageEvent) => {
            if (event.key === null || event.key === themeStorageKey()) {
                setPreference(readStoredTheme());
            }
        };
        window.addEventListener("storage", onStorage);
        return () => window.removeEventListener("storage", onStorage);
    }, []);

    const mode: ThemeMode = preference ?? (systemDark ? "dark" : "light");

    useLayoutEffect(() => {
        document.documentElement.dataset.theme = mode;
    }, [mode]);

    const toggle = useCallback(() => {
        const next: ThemeMode = mode === "dark" ? "light" : "dark";
        writeStoredTheme(next);
        setPreference(next);
    }, [mode]);

    const value = useMemo(() => ({ mode, toggle }), [mode, toggle]);

    return <ThemeContext value={value}>{children}</ThemeContext>;
}
