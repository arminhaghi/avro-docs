import { ConfigProvider, theme as antdTheme, type ThemeConfig } from "antd";
import type { JSX } from "react";
import { HashRouter, Route, Routes } from "react-router";
import Home from "./Home";
import Item from "./Item";
import AppLayout from "./components/AppLayout";
import SchemaError from "./components/SchemaError";
import { SchemaIndexProvider } from "./context/data";
import { ThemeProvider, useTheme } from "./context/theme";
import "antd/dist/reset.css";
import "./App.css";

/** Keeps the brand blues and layout spacing while modernising corners and surface contrast. */
const lightTheme: ThemeConfig = {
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

const darkTheme: ThemeConfig = {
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

function AppContent(): JSX.Element {
    const { mode } = useTheme();
    return (
        // Tags keep a gap after them, so that the branches of a union do not touch.
        <ConfigProvider theme={mode === "dark" ? darkTheme : lightTheme} tag={{ styles: { root: { marginInlineEnd: 8 } } }}>
            <SchemaIndexProvider>
                <HashRouter>
                    <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/:item" element={<AppLayout><Item /></AppLayout>} />
                        <Route path="*" element={<AppLayout><SchemaError message="Schema not found" detail="This page does not exist." /></AppLayout>} />
                    </Routes>
                </HashRouter>
            </SchemaIndexProvider>
        </ConfigProvider>
    );
}

export default function App(): JSX.Element {
    return (
        <ThemeProvider>
            <AppContent />
        </ThemeProvider>
    );
}
