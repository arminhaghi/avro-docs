import { CheckOutlined, LinkOutlined } from "@ant-design/icons";
import { Table, type TableColumnsType } from "antd";
import { useEffect, useMemo, useRef, useState, type JSX, type Key } from "react";
import { useSearchParams } from "react-router";
import { EnumColumns, RecordColumns } from "../models/TableColumns";
import type { SchemaContext } from "../schema/describe";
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

/** The body of a record's page: the table of its fields, with their count and a button that expands them all. */
const Record = ({ definition, context }: PropsType): JSX.Element => {
    const [searchParams] = useSearchParams();
    const targetField = searchParams.get("field") || undefined;
    const [expandedKeys, setExpandedKeys] = useState<Key[]>([]);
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

    const autoExpanded = highlightedTarget && dismissedTarget !== targetField ? highlightedTarget.ancestors : [];
    const effectiveExpandedKeys = autoExpanded.length > 0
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

    return (
        <div ref={wrapperRef}>
            {showToolbar && (
                <div className="record-toolbar">
                    <span className="record-field-count">{rows.length} {rows.length === 1 ? "field" : "fields"}</span>
                    {hasExpandable && (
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
                dataSource={rows}
                pagination={false}
                // Columns keep their widths whatever is in them.
                tableLayout="fixed"
                scroll={{ x: MIN_WIDTH }}
                rowClassName={row => highlightedTarget?.key === row.key ? "is-highlighted-row" : ""}
                locale={{ emptyText: "No fields" }}
                expandable={{
                    indentSize: INDENT,
                    expandedRowKeys: effectiveExpandedKeys,
                    onExpandedRowsChange: keys => {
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
