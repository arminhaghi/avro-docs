import { MoonOutlined, SunOutlined } from "@ant-design/icons";
import type { JSX } from "react";
import { useTheme } from "../context/theme";

/** Switches between light and dark, in the header and on the home page. */
const ThemeToggle = (): JSX.Element => {
    const { mode, toggle } = useTheme();
    const isDark = mode === "dark";
    const label = isDark ? "Switch to light mode" : "Switch to dark mode";

    return (
        <button
            type="button"
            className="app-theme-toggle"
            aria-label={label}
            title={label}
            aria-pressed={isDark}
            onClick={toggle}
        >
            {isDark ? <SunOutlined aria-hidden /> : <MoonOutlined aria-hidden />}
        </button>
    );
};

export default ThemeToggle;
