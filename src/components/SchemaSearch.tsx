import { Select, SelectProps } from "antd";
import { useEffect, useMemo, useRef, useState, type ComponentRef, type JSX } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { useSchemaIndex } from "../context/data";
import { groupByNamespace } from "../schema/schemaIndex";
import type { NamedKind } from "../schema/types";

type PropsType = Pick<SelectProps, "autoFocus" | "className" | "placeholder" | "size" | "style"> & {
    /** Enables `/` and Cmd/Ctrl+K to focus this search box. */
    shortcut?: boolean;
};

function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
        return false;
    }
    const tag = target.tagName;
    return target.isContentEditable || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/** The search box over all top-level types, used on the home page and in the header. */
const SchemaSearch = ({ shortcut, ...props }: PropsType): JSX.Element => {
    const index = useSchemaIndex();
    const navigate = useNavigate();
    const { item } = useParams<{ item?: string }>();
    const location = useLocation();
    const selectRef = useRef<ComponentRef<typeof Select>>(null);
    // The text typed in the box. antd empties it when the list closes, but not through onSearch on a choice.
    const [query, setQuery] = useState("");

    useEffect(() => {
        if (!shortcut) {
            return;
        }
        const onKeyDown = (event: KeyboardEvent) => {
            const isSlash = event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey;
            const isCmdK = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey;
            if (isCmdK || (isSlash && !isEditableTarget(event.target))) {
                event.preventDefault();
                selectRef.current?.focus();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [shortcut]);

    // Nested types are not in the dropdown list; avoid showing their raw full name in the box.
    const selected = item && index.has(item) ? item : undefined;

    const options = useMemo(() => groupByNamespace(index).map(group => ({
        label: <span className="schema-search-group">{group.label}</span>,
        // With a type open, antd highlights the first value that starts with the query. A heading
        // without a value reads as "undefined" there, so a query like "u" would highlight the heading.
        value: "",
        // antd would otherwise key every heading by that value. ":" cannot occur in a type name.
        key: `namespace:${group.label}`,
        options: group.entries.map(entry => ({ label: entry.name, value: entry.fullName, kind: entry.type })),
    })), [index]);

    return (
        <Select
            {...props}
            ref={selectRef}
            className={`schema-search ${props.className ?? ""}`}
            // The list is drawn outside the box, so its styles need a name of their own.
            classNames={{ popup: { root: "schema-search-popup" } }}
            // Group headings have an empty value, so only types are matched, by full name.
            showSearch={{
                searchValue: query,
                onSearch: setQuery,
                filterOption: (input, option) => String((option as { value?: string })?.value ?? "").toLowerCase().includes(input.toLowerCase()),
            }}
            allowClear
            // Enter opens the first match of a query. Without one it must not open an arbitrary type.
            defaultActiveFirstOption={query !== ""}
            aria-label="Search for a schema"
            value={selected}
            options={options}
            optionRender={option => {
                const kind = (option.data as { kind?: NamedKind }).kind;
                return (
                    <span className="search-option">
                        <span className="search-option-name">{option.label}</span>
                        {kind && <span className="search-option-kind">{kind}</span>}
                    </span>
                );
            }}
            notFoundContent={<p className="schema-search-empty">No matching schemas</p>}
            onSelect={value => {
                setQuery("");
                navigate(`/${value}`);
            }}
            onChange={(value: string | undefined) => {
                if (value === undefined && location.pathname !== "/") {
                    navigate("/");
                }
            }}
        />
    );
};

export default SchemaSearch;
