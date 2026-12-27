import { MenuOutlined, MoonOutlined, SunOutlined } from "@ant-design/icons";
import { Layout } from "antd";
import type { JSX, Ref } from "react";
import { Link } from "react-router";
import logoMark from "../assets/logo-mark.svg";
import { useSiteInfo } from "../context/data";
import { useTheme } from "../context/theme";
import { DEFAULT_TITLE } from "../schema/siteInfo";
import SchemaSearch from "./SchemaSearch";

interface PropsType {
    onOpenSidebar?: () => void;
    sidebarOpen?: boolean;
    sidebarToggleRef?: Ref<HTMLButtonElement>;
}

const AppHeader = ({ onOpenSidebar, sidebarOpen, sidebarToggleRef }: PropsType): JSX.Element => {
    const { Header } = Layout;
    const { title = DEFAULT_TITLE } = useSiteInfo();
    const { mode, toggle } = useTheme();
    const isDark = mode === "dark";
    const themeLabel = isDark ? "Switch to light mode" : "Switch to dark mode";

    return (
        <Header className="app-header" style={{ backgroundColor: "#00092D" }} >
            {onOpenSidebar && (
                <button
                    ref={sidebarToggleRef}
                    type="button"
                    className="app-sidebar-toggle"
                    aria-label="Browse schemas"
                    aria-expanded={sidebarOpen}
                    onClick={onOpenSidebar}
                >
                    <MenuOutlined aria-hidden />
                </button>
            )}
            <Link to="/" className="app-home-link">
                {/* A long title is cut off on screen, so it is also here in full. */}
                <h1 className="app-title" title={title}>
                    <img src={logoMark} className="app-title-mark" alt="" />
                    <span className="app-title-text">{title}</span>
                </h1>
            </Link>
            <SchemaSearch className="app-header-search" placeholder="Search schemas (/)" shortcut />
            <button
                type="button"
                className="app-theme-toggle"
                aria-label={themeLabel}
                title={themeLabel}
                aria-pressed={isDark}
                onClick={toggle}
            >
                {isDark ? <SunOutlined aria-hidden /> : <MoonOutlined aria-hidden />}
            </button>
        </Header>
    );
};

export default AppHeader;
