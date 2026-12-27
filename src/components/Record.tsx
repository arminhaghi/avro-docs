import { CheckOutlined, LinkOutlined } from "@ant-design/icons";
import { Table, type TableColumnsType } from "antd";
import { useEffect, useMemo, useRef, useState, type JSX, type Key } from "react";
import { useSearchParams } from "react-router";
import { EnumColumns, RecordColumns } from "../models/TableColumns";
import type { SchemaContext, TypeDescription } from "../schema/describe";
import { buildFieldRows, hasDefault, type EnumRow, type FieldRow } from "../schema/rows";
import type { NamedDefinition } from "../schema/types";
import { copyText } from "../utils/copyText";
import Markdown from "./Markdown";

interface PropsType {
    definition: NamedDefinition;
    context: SchemaContext;
}

/** Space, in pixels, by which each level of nesting is indented. */
const INDENT = 24;

/** The table's width, in pixels, below which it scrolls sideways rather than squeeze its columns further. */
const MIN_WIDTH = 900;

/**
 * The table is a tree: a record field's children are its own fields. An enum field has a single
 * child instead, a row that spans the table and holds the enum's doc and list of symbols.
 */
type TableRow = Omit<FieldRow, "children" | "enumRows" | "enumDoc"> & {
    fieldPath: string;
    children?: TableRow[];
    symbols?: { depth: number; doc: string; rows: EnumRow[] };
};

function toTableRows(fields: FieldRow[], depth = 0, prefix = ""): TableRow[] {
    return fields.map(({ enumRows, enumDoc, children, ...field }) => {
        const fieldPath = prefix ? `${prefix}.${field.name}` : field.name;
        return {
            ...field,
            fieldPath,
            children: enumRows
                ? [{ ...field, fieldPath, key: `${field.key}/symbols`, symbols: { depth: depth + 1, doc: enumDoc ?? "", rows: enumRows } }]
                : children && toTableRows(children, depth + 1, fieldPath),
        };
    });
}

function collectExpandableKeys(rows: TableRow[]): Key[] {
    const keys: Key[] = [];
    for (const row of rows) {
        if (row.children?.length) {
            keys.push(row.key);
            keys.push(...collectExpandableKeys(row.children));
        }
    }
    return keys;
}

function typeText(type: TypeDescription): string {
    return type.parts.map(part => part.text).join("");
}

function rowMatches(row: TableRow, needle: string): boolean {
    if (row.symbols) {
        return false;
    }
    return row.name.toLowerCase().includes(needle)
        || row.doc.toLowerCase().includes(needle)
        || (row.aliases?.some(alias => alias.toLowerCase().includes(needle)) ?? false)
        || typeText(row.type).toLowerCase().includes(needle);
}

function filterRows(rows: TableRow[], needle: string): { rows: TableRow[]; expanded: Key[]; matchCount: number } {
    const expanded: Key[] = [];
    let matchCount = 0;

    const visit = (list: TableRow[]): TableRow[] => {
        const kept: TableRow[] = [];
        for (const row of list) {
            if (row.symbols) {
                continue;
            }
            const selfMatch = rowMatches(row, needle);
            if (selfMatch) {
                matchCount++;
            }
            const isEnum = row.children?.some(child => child.symbols);
            const filteredChildren = !isEnum && row.children ? visit(row.children) : [];
            if (selfMatch || filteredChildren.length > 0) {
                if (filteredChildren.length > 0) {
                    expanded.push(row.key);
                    kept.push({ ...row, children: filteredChildren });
                } else {
                    kept.push(row);
                }
            }
        }
        return kept;
    };

    return { rows: visit(rows), expanded, matchCount };
}

function findFieldPath(rows: TableRow[], target: string): { key: Key; ancestors: Key[] } | undefined {
    const walk = (list: TableRow[], ancestors: Key[]): { key: Key; ancestors: Key[] } | undefined => {
        for (const row of list) {
            if (row.symbols) {
                continue;
            }
            if (row.fieldPath === target) {
                return { key: row.key, ancestors };
            }
            if (row.children) {
                const found = walk(row.children, [...ancestors, row.key]);
                if (found) {
                    return found;
                }
            }
        }
        return undefined;
    };
    return walk(rows, []);
}

const CopyFieldLinkButton = ({ fieldPath }: { fieldPath: string }): JSX.Element => {
    const [copied, setCopied] = useState(false);
    const timerRef = useRef<number>(undefined);

    useEffect(() => () => window.clearTimeout(timerRef.current), []);

    const copy = async () => {
        window.clearTimeout(timerRef.current);
        const url = new URL(window.location.href);
        const [hashPath, hashSearch = ""] = url.hash.replace(/^#/, "").split("?");
        const params = new URLSearchParams(hashSearch);
        params.set("field", fieldPath);
        url.hash = `#${hashPath}?${params.toString()}`;
        try {
            await copyText(url.toString());
        } catch {
            return;
        }
        setCopied(true);
        timerRef.current = window.setTimeout(() => setCopied(false), 1500);
    };

    return (
        <button
            type="button"
            className={copied ? "field-anchor-btn is-copied" : "field-anchor-btn"}
            aria-label={copied ? `Copied link to ${fieldPath}` : `Copy link to ${fieldPath}`}
            title={copied ? "Link copied" : "Copy link to field"}
            onClick={copy}
        >
            {copied ? <CheckOutlined aria-hidden /> : <LinkOutlined aria-hidden />}
        </button>
    );
};

/** The record's columns: without the one for defaults when no field, at any depth, has one. */
function toTableColumns(withDefaults: boolean): TableColumnsType<TableRow> {
    const shown = RecordColumns.filter(column => withDefaults || column.key !== "default");
    return shown.map((column, columnIndex) => {
        const dataIndex = "dataIndex" in column && typeof column.dataIndex === "string" ? column.dataIndex : undefined;
        return {
            title: typeof column.title === "function" ? undefined : column.title,
            key: column.key,
            width: column.width,
            dataIndex,
            onCell: ({ symbols }) => {
                if (!symbols) {
                    return {};
                }
                if (columnIndex > 0) {
                    return { colSpan: 0 };
                }
                return {
                    colSpan: shown.length,
                    className: "symbols-cell",
                    // The cell's own padding, plus the indent of a field at this depth.
                    style: { paddingInlineStart: 16 + symbols.depth * INDENT },
                };
            },
            render: (value, row, index) => {
                if (row.symbols) {
                    if (columnIndex !== 0) {
                        return null;
                    }
                    return (
                        <div className="inline-enum">
                            {row.symbols.doc && (
                                <div className="inline-enum-doc">
                                    <Markdown text={row.symbols.doc} />
                                </div>
                            )}
                            <Table bordered columns={EnumColumns} dataSource={row.symbols.rows} pagination={false} />
                        </div>
                    );
                }
                const rendered = column.render ? column.render(value, row, index) : value;
                if (columnIndex === 0) {
                    return (
                        <div className="field-name-cell">
                            {rendered}
                            <CopyFieldLinkButton fieldPath={row.fieldPath} />
                        </div>
                    );
                }
                return rendered;
            },
        };
    });
}

/** The body of a record's page: the table of its fields, with optional filter and expand controls. */
const Record = ({ definition, context }: PropsType): JSX.Element => {
    const [searchParams] = useSearchParams();
    const targetField = searchParams.get("field") || undefined;
    const [query, setQuery] = useState("");
    const [expandedKeys, setExpandedKeys] = useState<Key[]>([]);
    // What the reader opened and closed while filtering. It holds for that filter only, not the unfiltered table.
    const [filterExpanded, setFilterExpanded] = useState<{ needle: string; keys: Key[] }>();
    const wrapperRef = useRef<HTMLDivElement>(null);

    const { rows, columns, allExpandableKeys } = useMemo(() => {
        const fields = buildFieldRows(definition, context);
        const tableRows = toTableRows(fields);
        return {
            rows: tableRows,
            columns: toTableColumns(hasDefault(fields)),
            allExpandableKeys: collectExpandableKeys(tableRows),
        };
    }, [definition, context]);

    const highlightedTarget = useMemo(
        () => targetField ? findFieldPath(rows, targetField) : undefined,
        [rows, targetField],
    );
    const [dismissedTarget, setDismissedTarget] = useState<string | undefined>(undefined);

    useEffect(() => {
        if (!highlightedTarget) {
            return;
        }
        const timer = window.setTimeout(() => {
            const targetKey = String(highlightedTarget.key);
            const el = Array.from(wrapperRef.current?.querySelectorAll("[data-row-key]") ?? [])
                .find(node => node.getAttribute("data-row-key") === targetKey);
            el?.scrollIntoView?.({ block: "center" });
        }, 0);
        return () => window.clearTimeout(timer);
    }, [highlightedTarget]);

    const needle = query.trim().toLowerCase();
    const filtered = useMemo(
        () => needle ? filterRows(rows, needle) : undefined,
        [rows, needle],
    );

    const shownRows = filtered ? filtered.rows : rows;
    const autoExpanded = highlightedTarget && dismissedTarget !== targetField ? highlightedTarget.ancestors : [];
    const effectiveExpandedKeys = filtered
        ? filterExpanded?.needle === needle ? filterExpanded.keys : filtered.expanded
        : autoExpanded.length > 0
            ? Array.from(new Set([...expandedKeys, ...autoExpanded]))
            : expandedKeys;
    const hasExpandable = allExpandableKeys.length > 0;
    const showToolbar = rows.length > 0 && (hasExpandable || rows.length >= 6);
    const allExpanded = hasExpandable && allExpandableKeys.every(key => effectiveExpandedKeys.includes(key));

    const toggleExpandAll = () => {
        if (targetField) {
            setDismissedTarget(targetField);
        }
        setExpandedKeys(allExpanded ? [] : allExpandableKeys);
    };

    const countText = filtered
        ? `${filtered.matchCount} matching`
        : `${rows.length} ${rows.length === 1 ? "field" : "fields"}`;

    return (
        <div ref={wrapperRef}>
            {showToolbar && (
                <div className="record-toolbar">
                    <input
                        type="search"
                        className="record-filter-input"
                        aria-label="Filter fields"
                        placeholder="Filter fields…"
                        value={query}
                        onChange={event => setQuery(event.target.value)}
                    />
                    <span className="record-field-count" role="status">{countText}</span>
                    {hasExpandable && !filtered && (
                        <button
                            type="button"
                            className="record-expand-toggle"
                            onClick={toggleExpandAll}
                        >
                            {allExpanded ? "Collapse all" : "Expand all"}
                        </button>
                    )}
                </div>
            )}
            <Table
                bordered
                className="record-table"
                columns={columns}
                dataSource={shownRows}
                pagination={false}
                // Columns keep their widths whatever is in them.
                tableLayout="fixed"
                scroll={{ x: MIN_WIDTH }}
                rowClassName={row => highlightedTarget?.key === row.key ? "is-highlighted-row" : ""}
                locale={{ emptyText: filtered ? "No matching fields" : "No fields" }}
                expandable={{
                    indentSize: INDENT,
                    expandedRowKeys: effectiveExpandedKeys,
                    onExpandedRowsChange: keys => {
                        if (filtered) {
                            setFilterExpanded({ needle, keys: [...keys] });
                            return;
                        }
                        if (targetField) {
                            setDismissedTarget(targetField);
                        }
                        setExpandedKeys([...keys]);
                    },
                }}
            />
        </div>
    );
};

export default Record;
