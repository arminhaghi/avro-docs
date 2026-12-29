/** The home page's summary of the catalog: a strip at its foot, with a breakdown that opens above it. */
import { BarChartOutlined, DownOutlined } from "@ant-design/icons";
import { useId, useLayoutEffect, useMemo, useRef, useState, type JSX, type RefObject } from "react";
import { useSchemaIndex, useSiteInfo } from "../context/data";
import { catalogStats, CatalogStats, shareLabel } from "../schema/catalogStats";
import type { NamedKind } from "../schema/types";
import { readBreakdownOpen, writeBreakdownOpen } from "../storage/breakdown";
import { useFavorites, useRecents } from "../storage/savedPages";

/**
 * The breakdown lists up to this many groups in full. A longer list is cut to the pinned groups, made up
 * with the largest of the others to the second number.
 */
const MAX_GROUPS_IN_FULL = 8;
const TOP_GROUPS = 6;

/** Room kept between a focused element and the dock, for its outline. */
const FOCUS_ROOM = 8;

const plural = (count: number, one: string, many = `${one}s`): string => count === 1 ? one : many;

const kindLabel = (kind: NamedKind, count: number): string =>
    // "Fixed" is not a noun of its own, so it has no plural.
    kind === "fixed" ? kind : plural(count, kind);

/**
 * The dock lies over the bottom of the window. Its height is given to the stylesheet, which keeps that much
 * scroll padding under the page, so that tabbing does not leave the focused element hidden behind it.
 */
function useDockHeight(dockRef: RefObject<HTMLDivElement | null>) {
    useLayoutEffect(() => {
        const dock = dockRef.current!;
        const root = document.documentElement;
        const update = () => {
            // On a small window the dock is an ordinary part of the page, and covers nothing.
            const height = isSticky(dock) ? dock.offsetHeight + FOCUS_ROOM : 0;
            root.style.setProperty("--dock-height", `${height}px`);
        };
        // Its height changes as the breakdown opens and as the strip wraps.
        const observer = new ResizeObserver(update);
        observer.observe(dock);
        // The size of the window decides whether it is sticky, without necessarily changing its own.
        window.addEventListener("resize", update);
        update();
        return () => {
            observer.disconnect();
            window.removeEventListener("resize", update);
            root.style.removeProperty("--dock-height");
        };
    }, [dockRef]);
}

const isSticky = (element: Element): boolean => getComputedStyle(element).position === "sticky";

const Breakdown = ({ stats }: { stats: CatalogStats }): JSX.Element => {
    const { schemas, groups, pinned, groupsAreNamespaces } = stats;
    // The pinned groups come first, so cutting the list never loses one.
    const shown = groups.length > MAX_GROUPS_IN_FULL ? groups.slice(0, Math.max(TOP_GROUPS, pinned)) : groups;
    // Not always the first row: a pinned group keeps its place, however small.
    const largest = Math.max(...shown.map(group => group.count));
    const others = groups.slice(shown.length);
    const otherSchemas = others.reduce((total, group) => total + group.count, 0);
    const headingId = useId();

    return (
        // It scrolls when it is tall, and not every browser lets the keyboard reach a scroller by itself.
        <div className="home-breakdown" role="group" aria-labelledby={headingId} tabIndex={0}>
            <div className="home-breakdown-body">
                <h2 id={headingId}>Schemas by {groupsAreNamespaces ? "namespace" : "namespace group"}</h2>
                <ul className="breakdown-list">
                    {shown.map(({ name, count }) => (
                        <li key={name}>
                            {/* Against the largest group listed, which fills its row. */}
                            <span className="breakdown-bar" style={{ width: `${count / largest * 100}%` }} aria-hidden />
                            <span className="breakdown-name" title={name}>{name}</span>{" "}
                            <span className="breakdown-share">{shareLabel(count, schemas)}</span>{" "}
                            <span className="breakdown-count">{count}</span>
                        </li>
                    ))}
                </ul>
                {others.length > 0 && (
                    <p className="breakdown-others">
                        +{others.length} other {plural(others.length, "group")}, {otherSchemas} {plural(otherSchemas, "schema")}
                    </p>
                )}
            </div>
        </div>
    );
};

const CatalogSummary = (): JSX.Element => {
    const index = useSchemaIndex();
    const { groups: pins } = useSiteInfo();
    const stats = useMemo(() => catalogStats(index, pins), [index, pins]);
    const { schemas, kinds, namespaces, groups } = stats;
    const favorites = useFavorites(index);
    const recents = useRecents(index);
    const hasSavedPages = favorites.length > 0 || recents.length > 0;
    const canBreakDown = groups.length > 1;
    // With no saved pages to show, as on a first visit, it opens by itself; otherwise it is as it was left.
    // Decided once, so that the breakdown does not move when the saved pages change under the reader.
    const [open, setOpen] = useState(() => canBreakDown && (!hasSavedPages || readBreakdownOpen()));
    const dockRef = useRef<HTMLDivElement>(null);
    const pressedRef = useRef(false);
    const breakdownId = useId();
    useDockHeight(dockRef);

    const toggle = () => {
        // With no saved pages a press is for this view only, or the automatic opening would be remembered.
        if (hasSavedPages) {
            writeBreakdownOpen(!open);
        }
        pressedRef.current = true;
        setOpen(!open);
    };

    // Where the dock is part of the page, the breakdown pushes the strip and its button out of the window.
    // Only after a press: a breakdown that is open from the start must not scroll the page.
    useLayoutEffect(() => {
        if (pressedRef.current && open && !isSticky(dockRef.current!)) {
            dockRef.current!.scrollIntoView?.({ block: "nearest" });
        }
        pressedRef.current = false;
    }, [open]);

    return (
        <div className="home-dock" ref={dockRef}>
            {/* Always there, so that the button has something to point at. */}
            <div id={breakdownId}>
                {open && <Breakdown stats={stats} />}
            </div>
            <div className="home-strip">
                <div className="home-strip-clip">
                    <p className="home-strip-items">
                        <span><b>{schemas}</b> {plural(schemas, "schema")}</span>{" "}
                        <span>
                            {kinds.map(({ kind, count }, position) => (
                                <span key={kind}>{position > 0 && " / "}<b>{count}</b> {kindLabel(kind, count)}</span>
                            ))}
                        </span>{" "}
                        <span><b>{namespaces}</b> {plural(namespaces, "namespace")}</span>{" "}
                        {/* As many groups as namespaces says nothing new. */}
                        {groups.length !== namespaces && (
                            <span><b>{groups.length}</b> namespace {plural(groups.length, "group")}</span>
                        )}{" "}
                        {canBreakDown && (
                            <span>
                                <button
                                    type="button"
                                    className="home-strip-toggle"
                                    aria-expanded={open}
                                    aria-controls={breakdownId}
                                    onClick={toggle}
                                >
                                    {open ? <DownOutlined aria-hidden /> : <BarChartOutlined aria-hidden />}
                                    {open ? "Hide breakdown" : "View breakdown"}
                                </button>
                            </span>
                        )}
                    </p>
                </div>
            </div>
        </div>
    );
};

export default CatalogSummary;
