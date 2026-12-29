import { Input } from "antd";
import { useId, useLayoutEffect, useMemo, useRef, useState, type JSX } from "react";
import { Link } from "react-router";
import { useReferences } from "../context/data";
import { resolveName } from "../schema/names";
import type { FieldReference } from "../schema/references";
import { compare, NO_NAMESPACE_LABEL } from "../schema/schemaIndex";
import BreakableName from "./BreakableName";
import ReferencePanel, { PanelToggle } from "./ReferencePanel";

/** Up to this many fields are simply shown. More are behind a button, so that they do not bury the page. */
const ALWAYS_SHOWN = 8;

/** How many more records are rendered at a time: a common type can be used by hundreds of them. */
const PAGE_SIZE = 100;

/** A list of more records than this has a box to filter it by. */
const FILTERABLE_ABOVE = 20;

/** A record that uses the type, with the fields that do. */
interface ReferencingRecord {
    fullName: string;
    namespace: string;
    name: string;
    /** Where the record itself is shown from. Absent when its own file will do. */
    source?: string;
    fields: FieldReference[];
}

const count = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? "" : "s"}`;

function referenceLink(recordFullName: string, source: string | undefined, fieldName?: string): string {
    const params = new URLSearchParams();
    if (source) {
        params.set("source", source);
    }
    if (fieldName) {
        params.set("field", fieldName);
    }
    const qs = params.toString();
    return `/${recordFullName}${qs ? `?${qs}` : ""}`;
}

function groupByRecord(references: FieldReference[]): ReferencingRecord[] {
    const records = new Map<string, ReferencingRecord>();
    for (const reference of [...references].sort((a, b) => compare(a.fieldName, b.fieldName))) {
        const fullName = reference.recordFullName;
        const record = records.get(fullName);
        if (!record) {
            const { namespace, name } = resolveName(fullName, undefined, "");
            records.set(fullName, { fullName, namespace, name, source: reference.source, fields: [reference] });
        } else {
            record.fields.push(reference);
            // Fields can come from different files; the record's own comes first.
            if (!reference.source) {
                record.source = undefined;
            }
        }
    }
    // By namespace first: the order of full names would split a namespace around the ones inside it.
    return Array.from(records.values())
        .sort((a, b) => compare(a.namespace, b.namespace) || compare(a.name, b.name));
}

/** A record matches by its full name, with all its fields, or else by the names of some of them. */
function filterRecords(records: ReferencingRecord[], query: string): ReferencingRecord[] {
    const sought = query.toLowerCase();
    return records.flatMap(record => {
        if (record.fullName.toLowerCase().includes(sought)) {
            return [record];
        }
        const fields = record.fields.filter(field => field.fieldName.toLowerCase().includes(sought));
        return fields.length ? [{ ...record, fields }] : [];
    });
}

/** One entry per record: its name, and then each of its fields that uses the type. */
const Entries = ({ records }: { records: ReferencingRecord[] }): JSX.Element => (
    <ul className="type-references-list">
        {records.map(({ fullName, name, source, fields }) => {
            // A field without a name cannot be linked to; the link to its record stands for it.
            const named = fields.filter(field => field.fieldName);
            return (
                <li key={fullName} className="ref-entry">
                    <Link className="ref-record" to={referenceLink(fullName, source)} title={fullName}>
                        <BreakableName name={name} />
                    </Link>
                    {named.length > 0 && (
                        <ul className="ref-fields" aria-label={`Fields of ${name}`}>
                            {named.map(field => (
                                <li key={field.fieldName}>
                                    <Link
                                        className="ref-field"
                                        to={referenceLink(fullName, field.source, field.fieldName)}
                                        // Says which record, also to who goes from link to link.
                                        aria-label={`${name}.${field.fieldName}`}
                                        title={`${fullName}.${field.fieldName}`}
                                    >
                                        <BreakableName name={field.fieldName} />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </li>
            );
        })}
    </ul>
);

interface CollapsedProps {
    records: ReferencingRecord[];
    fieldCount: number;
    /** The row's label. */
    labelId: string;
}

/** A long list of references: closed until asked for, then grouped by namespace and rendered in steps. */
const CollapsedReferences = ({ records, fieldCount, labelId }: CollapsedProps): JSX.Element => {
    const id = useId();
    const listRef = useRef<HTMLDivElement>(null);
    const firstNewRef = useRef<number>(undefined);
    const [expanded, setExpanded] = useState(false);
    const [limit, setLimit] = useState(PAGE_SIZE);
    const [query, setQuery] = useState("");
    const sought = query.trim();
    const matches = useMemo(() => sought ? filterRecords(records, sought) : records, [records, sought]);
    const remaining = matches.length - limit;

    const groups = new Map<string, ReferencingRecord[]>();
    for (const record of expanded ? matches.slice(0, limit) : []) {
        const label = record.namespace || NO_NAMESPACE_LABEL;
        const group = groups.get(label);
        if (group) {
            group.push(record);
        } else {
            groups.set(label, [record]);
        }
    }

    const showMore = () => {
        firstNewRef.current = limit;
        setLimit(limit + PAGE_SIZE);
    };

    useLayoutEffect(() => {
        if (firstNewRef.current !== undefined) {
            // On to the first record that is new: the button itself may be gone, and the focus with it.
            listRef.current?.querySelectorAll<HTMLElement>(".ref-record")[firstNewRef.current]?.focus();
            firstNewRef.current = undefined;
        }
    }, [limit]);

    const matchMessage = matches.length
        ? count(matches.length, "matching record")
        : `No record or field matches \u201c${sought}\u201d.`;

    const filter = records.length > FILTERABLE_ABOVE && (
        <div className="type-references-filter">
            <Input
                type="search"
                aria-label="Filter references by record or field name"
                placeholder="Filter by record or field"
                value={query}
                onChange={event => {
                    setQuery(event.target.value);
                    setLimit(PAGE_SIZE);
                    // What matches is another list, to be read from its top.
                    listRef.current!.scrollTop = 0;
                }}
            />
            {/* Always there, so that what appears in it is announced. */}
            <div className="type-references-matches" role="status">{sought ? matchMessage : ""}</div>
        </div>
    );

    return (
        <>
            <PanelToggle labelId={labelId} panelId={id} expanded={expanded} onToggle={() => setExpanded(!expanded)}>
                {`${count(records.length, "record")} \u00b7 ${count(fieldCount, "field")}`}
            </PanelToggle>
            {expanded && (
                <ReferencePanel id={id} header={filter} listRef={listRef}>
                    {Array.from(groups, ([label, group]) => (
                        <div key={label}>
                            <div className="type-references-namespace">{label}</div>
                            <Entries records={group} />
                        </div>
                    ))}
                    {remaining > 0 && (
                        <button type="button" className="chip-button" onClick={showMore}>
                            Show {Math.min(remaining, PAGE_SIZE)} more
                        </button>
                    )}
                </ReferencePanel>
            )}
        </>
    );
};

/** The record fields, in any schema file, whose type uses this one. */
const ReferencedBy = ({ fullName }: { fullName: string }): JSX.Element | null => {
    const labelId = useId();
    const loaded = useReferences();
    const references = loaded === "failed" ? undefined : loaded?.get(fullName);
    const records = useMemo(() => groupByRecord(references ?? []), [references]);

    if (loaded === "failed") {
        return <p className="type-references type-references-error">References could not be loaded.</p>;
    }
    if (!references?.length) {
        return null;
    }
    return (
        <nav className="type-references" aria-label="Referenced by">
            <span id={labelId} className="type-references-label">Referenced by:</span>
            {references.length > ALWAYS_SHOWN ? (
                <CollapsedReferences records={records} fieldCount={references.length} labelId={labelId} />
            ) : (
                <Entries records={records} />
            )}
        </nav>
    );
};

export default ReferencedBy;
