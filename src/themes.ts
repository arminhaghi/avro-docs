import { theme as antdTheme, type ThemeConfig } from "antd";

/*
 * antd's two themes. antd computes further colours from these tokens (link hover, split lines, outlines),
 * which takes real colour values, so they are written out here rather than taken from App.css's variables.
 * In dark mode these must match, as themes.test.ts checks:
 *   colorBgLayout = --page-bg, colorBgContainer = --surface, colorBorder and colorBorderSecondary =
 *   --surface-border, colorLink = --accent.
 * In light mode colorBgLayout, the type pages' grey, = --home-bg.
 */

/** Keeps the brand blues and layout spacing while modernising corners and surface contrast. */
export const lightTheme: ThemeConfig = {
    token: {
        colorPrimary: "#1890ff",
        colorLink: "#1890ff",
        colorBgLayout: "#f5f7fa",
        borderRadius: 6,
    },
    components: {
        Layout: {
            headerPadding: "0 24px",
        },
    },
};

export const darkTheme: ThemeConfig = {
    algorithm: antdTheme.darkAlgorithm,
    token: {
        colorPrimary: "#38bdf8",
        colorLink: "#60a5fa",
        colorBgLayout: "#0b1120",
        colorBgContainer: "#111827",
        colorBgElevated: "#1e293b",
        colorBorder: "#1f2937",
        colorBorderSecondary: "#1f2937",
        borderRadius: 6,
    },
    components: {
        Layout: {
            headerPadding: "0 24px",
        },
    },
};
