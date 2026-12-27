import { CloseOutlined, DownOutlined, LeftOutlined, RightOutlined } from "@ant-design/icons";
import { useDeferredValue, useEffect, useMemo, useRef, useState, type JSX, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router";
import { useSchemaIndex } from "../context/data";
import { NO_NAMESPACE_LABEL } from "../schema/schemaIndex";
import { buildSidebarData, filterSidebarGroups, GROUP_PAGE_SIZE } from "../schema/sidebarGroups";
import type { NamedKind } from "../schema/types";

interface PropsType {
    mobileOpen: boolean;
    onMobileClose: () => void;
    collapsed: boolean;
    onToggleCollapsed: () => void;
}

const kindShort: Record<NamedKind, string> = {
    record: "R",
    enum: "E",
    fixed: "F",
};

const kindLabel: Record<NamedKind, string> = {
    record: "Record",
    enum: "Enum",
    fixed: "Fixed",
};

function highlightMatch(text: string, needle: string): ReactNode {
    if (!needle) {
        return text;
    }
    const idx = text.toLowerCase().indexOf(needle);
    if (idx < 0) {
        return text;
    }
    return (
        <>
            {text.slice(0, idx)}
            <mark className="sidebar-match">{text.slice(idx, idx + needle.length)}</mark>
            {text.slice(idx + needle.length)}
        </>
    );
}

/** Persistent namespace/schema browser for type pages, collapsible on desktop and a drawer on narrow screens. */
const SchemaSidebar = ({ mobileOpen, onMobileClose, collapsed, onToggleCollapsed }: PropsType): JSX.Element | null => {
    const index = useSchemaIndex();
    const { item } = useParams<{ item?: string }>();
    const location = useLocation();
    const activeRef = useRef<HTMLAnchorElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);

    const [filter, setFilter] = useState("");
    const deferredFilter = useDeferredValue(filter);
    const [kindFilter, setKindFilter] = useState<NamedKind | "all">("all");
    const [allOpenOverride, setAllOpenOverride] = useState<boolean | undefined>(undefined);
    const [groupOverrides, setGroupOverrides] = useState<ReadonlyMap<string, boolean>>(() => new Map());
    const [groupLimits, setGroupLimits] = useState<Record<string, number>>({});

    const source = new URLSearchParams(location.search).get("source") || undefined;
    const activeFullName = item && index.has(item) ? item : source && index.has(source) ? source : undefined;
    const activeEntry = activeFullName ? index.get(activeFullName) : undefined;
    const activeGroupKey = activeEntry ? (activeEntry.namespace || NO_NAMESPACE_LABEL) : undefined;

    const { allGroups, commonPrefix, availableKinds, defaultOpenAll } = useMemo(
        () => buildSidebarData(index),
        [index],
    );

    const needle = deferredFilter.trim().toLowerCase();
    const isFiltering = needle !== "" || kindFilter !== "all";

    const { groups, matchCount } = useMemo(
        () => filterSidebarGroups(allGroups, deferredFilter, kindFilter),
        [allGroups, deferredFilter, kindFilter],
    );

    useEffect(() => {
        if (!mobileOpen) {
            return;
        }
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                onMobileClose();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [mobileOpen, onMobileClose]);

    // The drawer covers the page, so the keyboard goes with it. It is only ever opened on narrow screens.
    useEffect(() => {
        if (mobileOpen) {
            closeRef.current?.focus({ preventScroll: true });
        }
    }, [mobileOpen]);

    useEffect(() => {
        activeRef.current?.scrollIntoView?.({ block: "nearest" });
    }, [activeFullName]);

    if (index.size === 0) {
        return null;
    }

    const isGroupOpen = (key: string): boolean => {
        if (isFiltering) {
            return true;
        }
        const override = groupOverrides.get(key);
        if (override !== undefined) {
            return override;
        }
        if (allOpenOverride !== undefined) {
            return allOpenOverride;
        }
        return defaultOpenAll || key === activeGroupKey;
    };

    const toggleGroup = (key: string) => {
        const nextOpen = !isGroupOpen(key);
        setGroupOverrides(current => {
            const next = new Map(current);
            next.set(key, nextOpen);
            return next;
        });
    };

    const allGroupsOpen = groups.length > 0 && groups.every(group => isGroupOpen(group.key));

    const toggleAllGroups = () => {
        setAllOpenOverride(!allGroupsOpen);
        setGroupOverrides(new Map());
    };

    const showMore = (key: string, currentLimit: number, remaining: number) => {
        const step = remaining <= GROUP_PAGE_SIZE * 2 ? remaining : GROUP_PAGE_SIZE;
        setGroupLimits(current => ({ ...current, [key]: currentLimit + step }));
    };

    const classes = [
        "schema-sidebar",
        collapsed && "is-collapsed",
        mobileOpen && "is-mobile-open",
    ].filter(Boolean).join(" ");

    return (
        <>
            {mobileOpen && (
                <div
                    className="sidebar-backdrop"
                    aria-hidden="true"
                    onClick={onMobileClose}
                />
            )}
            <aside className={classes}>
                <div className="sidebar-head">
                    {!collapsed && (
                        <>
                            <span className="sidebar-title">Schemas</span>
                            <span className="sidebar-count" aria-label={`${index.size} schemas`}>{index.size}</span>
                        </>
                    )}
                    <button
                        type="button"
                        className="sidebar-collapse-btn"
                        aria-expanded={!collapsed}
                        aria-label={collapsed ? "Expand schema list" : "Collapse schema list"}
                        title={collapsed ? "Expand schema list" : "Collapse schema list"}
                        onClick={onToggleCollapsed}
                    >
                        {collapsed ? <RightOutlined aria-hidden /> : <LeftOutlined aria-hidden />}
                    </button>
                    <button
                        ref={closeRef}
                        type="button"
                        className="sidebar-close-btn"
                        aria-label="Close schema list"
                        title="Close schema list"
                        onClick={onMobileClose}
                    >
                        <CloseOutlined aria-hidden />
                    </button>
                </div>
                <div className="sidebar-body">
                    <div className="sidebar-filter">
                        <input
                            type="search"
                            className="sidebar-filter-input"
                            aria-label="Filter schemas"
                            placeholder="Filter schemas…"
                            value={filter}
                            onChange={event => setFilter(event.target.value)}
                        />
                        {availableKinds.length > 1 && (
                            <div className="sidebar-kind-filters" role="group" aria-label="Filter by schema kind">
                                <button
                                    type="button"
                                    className={kindFilter === "all" ? "sidebar-kind-pill is-active" : "sidebar-kind-pill"}
                                    aria-pressed={kindFilter === "all"}
                                    onClick={() => setKindFilter("all")}
                                >
                                    All
                                </button>
                                {availableKinds.map(kind => (
                                    <button
                                        key={kind}
                                        type="button"
                                        className={kindFilter === kind ? "sidebar-kind-pill is-active" : "sidebar-kind-pill"}
                                        aria-pressed={kindFilter === kind}
                                        onClick={() => setKindFilter(kind)}
                                    >
                                        {kindLabel[kind]}
                                    </button>
                                ))}
                            </div>
                        )}
                        {(isFiltering || groups.length > 1) && (
                            <div className="sidebar-controls">
                                {isFiltering ? (
                                    <span className="sidebar-filter-meta" role="status">
                                        {matchCount} of {index.size}
                                    </span>
                                ) : (
                                    <span className="sidebar-filter-meta">
                                        {groups.length} namespaces
                                    </span>
                                )}
                                {!isFiltering && groups.length > 1 && (
                                    <button
                                        type="button"
                                        className="sidebar-groups-toggle"
                                        onClick={toggleAllGroups}
                                    >
                                        {allGroupsOpen ? "Collapse all" : "Expand all"}
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                    <nav className="sidebar-nav" aria-label="Schemas">
                        {commonPrefix && (
                            <div className="sidebar-prefix" title={`Shared namespace prefix: ${commonPrefix}`}>
                                {commonPrefix}.*
                            </div>
                        )}
                        {groups.length === 0 ? (
                            <p className="sidebar-empty">No matching schemas</p>
                        ) : (
                            groups.map(group => {
                                const open = isGroupOpen(group.key);
                                const activeIdx = activeFullName
                                    ? group.entries.findIndex(entry => entry.fullName === activeFullName)
                                    : -1;
                                const baseLimit = groupLimits[group.key] ?? GROUP_PAGE_SIZE;
                                const effectiveLimit = activeIdx >= baseLimit
                                    ? Math.max(baseLimit, activeIdx + 10)
                                    : baseLimit;
                                const visibleEntries = open ? group.entries.slice(0, effectiveLimit) : [];
                                const remaining = group.entries.length - visibleEntries.length;

                                return (
                                    <div key={group.key} className="sidebar-group">
                                        <button
                                            type="button"
                                            className="sidebar-group-toggle"
                                            aria-expanded={open}
                                            title={group.fullLabel}
                                            onClick={() => toggleGroup(group.key)}
                                            disabled={isFiltering}
                                        >
                                            <span className="sidebar-group-chevron" aria-hidden="true">
                                                {open ? <DownOutlined /> : <RightOutlined />}
                                            </span>
                                            <span className="sidebar-group-label">{group.displayLabel}</span>
                                            <span className="sidebar-group-count">{group.entries.length}</span>
                                        </button>
                                        {open && (
                                            <ul className="sidebar-list">
                                                {visibleEntries.map(entry => {
                                                    const active = entry.fullName === activeFullName;
                                                    return (
                                                        <li key={entry.fullName}>
                                                            <Link
                                                                ref={active ? activeRef : undefined}
                                                                to={`/${entry.fullName}`}
                                                                className={active ? "sidebar-link is-active" : "sidebar-link"}
                                                                aria-current={active ? "page" : undefined}
                                                                title={entry.fullName}
                                                                onClick={onMobileClose}
                                                            >
                                                                <span className="sidebar-link-name">
                                                                    {highlightMatch(entry.name, needle)}
                                                                </span>
                                                                <span
                                                                    className={`sidebar-kind kind-${entry.type}`}
                                                                    title={entry.type}
                                                                    aria-hidden="true"
                                                                >
                                                                    {kindShort[entry.type]}
                                                                </span>
                                                            </Link>
                                                        </li>
                                                    );
                                                })}
                                                {remaining > 0 && (
                                                    <li>
                                                        <button
                                                            type="button"
                                                            className="sidebar-more-btn"
                                                            onClick={() => showMore(group.key, effectiveLimit, remaining)}
                                                        >
                                                            Show {remaining <= GROUP_PAGE_SIZE * 2 ? remaining : GROUP_PAGE_SIZE} more ({remaining} left)
                                                        </button>
                                                    </li>
                                                )}
                                            </ul>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </nav>
                </div>
            </aside>
        </>
    );
};

export default SchemaSidebar;
