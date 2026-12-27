import { Layout } from "antd";
import { useCallback, useEffect, useRef, useState, type JSX, type ReactNode } from "react";
import { useSchemaIndex, useSiteInfo } from "../context/data";
import AppFooter from "./AppFooter";
import AppHeader from "./AppHeader";
import SchemaSidebar from "./SchemaSidebar";

interface PropsType {
    children: ReactNode;
}

function sidebarStorageKey(): string {
    return `avro-docs:${new URL(import.meta.env.BASE_URL, window.location.href).pathname}:sidebar`;
}

function readSidebarCollapsed(): boolean {
    try {
        return window.localStorage.getItem(sidebarStorageKey()) === "collapsed";
    } catch {
        return false;
    }
}

function writeSidebarCollapsed(collapsed: boolean): void {
    try {
        window.localStorage.setItem(sidebarStorageKey(), collapsed ? "collapsed" : "expanded");
    } catch {
        // Storage may be blocked; ignore.
    }
}

const AppLayout = (props: PropsType): JSX.Element => {
    const { Content } = Layout;
    const index = useSchemaIndex();
    const site = useSiteInfo();
    const showSidebar = site.sidebar !== false && index.size > 0;
    const [mobileOpen, setMobileOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(readSidebarCollapsed);

    const toggleCollapsed = useCallback(() => {
        setCollapsed(current => {
            const next = !current;
            writeSidebarCollapsed(next);
            return next;
        });
    }, []);

    const closeMobile = useCallback(() => setMobileOpen(false), []);
    const sidebarToggleRef = useRef<HTMLButtonElement>(null);
    const wasMobileOpenRef = useRef(false);

    // Focus goes back to the button that opens the drawer, however it was closed. Only after it was open:
    // sidebar links also report a close on desktop.
    useEffect(() => {
        if (wasMobileOpenRef.current && !mobileOpen) {
            // The header may be scrolled out of sight, and closing the drawer must not move the page.
            sidebarToggleRef.current?.focus({ preventScroll: true });
        }
        wasMobileOpenRef.current = mobileOpen;
    }, [mobileOpen]);

    return (
        <Layout style={{ minHeight: "100vh" }}>
            <AppHeader
                onOpenSidebar={showSidebar ? () => setMobileOpen(true) : undefined}
                sidebarOpen={mobileOpen}
                sidebarToggleRef={sidebarToggleRef}
            />
            <div className="app-body">
                {showSidebar && (
                    <SchemaSidebar
                        mobileOpen={mobileOpen}
                        onMobileClose={closeMobile}
                        collapsed={collapsed}
                        onToggleCollapsed={toggleCollapsed}
                    />
                )}
                <div className="app-main">
                    <Content className="content-layout">
                        {props.children}
                    </Content>
                    <AppFooter />
                </div>
            </div>
        </Layout>
    );
};

export default AppLayout;
