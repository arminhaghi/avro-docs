import { DownOutlined, RightOutlined } from "@ant-design/icons";
import { useId, useMemo, useState, type JSX } from "react";
import { Link } from "react-router";
import { useReferences } from "../context/data";
import { resolveName } from "../schema/names";
import type { FieldReference } from "../schema/references";
import { compare, NO_NAMESPACE_LABEL } from "../schema/schemaIndex";

/** Up to this many are simply shown. More are behind a button, so that they do not bury the page. */
const ALWAYS_SHOWN = 8;

/** How many more are rendered at a time: a common type can be used by hundreds of records. */
const PAGE_SIZE = 100;

type NamedReference = FieldReference & { namespace: string; recordName: string };

const count = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? "" : "s"}`;

function referenceLink({ recordFullName, fieldName, source }: FieldReference): string {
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

const Chips = ({ references }: { references: NamedReference[] }): JSX.Element => (
    <ul className="type-references-list">
        {references.map(ref => (
            <li key={`${ref.recordFullName}.${ref.fieldName}`}>
                <Link
                    className="ref-link"
                    to={referenceLink(ref)}
                    title={`${ref.recordFullName}${ref.fieldName ? `.${ref.fieldName}` : ""}`}
                >
                    {ref.fieldName ? `${ref.recordName}.${ref.fieldName}` : ref.recordName}
                </Link>
            </li>
        ))}
    </ul>
);

/** A long list of references: closed until asked for, then grouped by namespace and rendered in steps. */
const CollapsedReferences = ({ references }: { references: NamedReference[] }): JSX.Element => {
    const id = useId();
    const [expanded, setExpanded] = useState(false);
    const [limit, setLimit] = useState(PAGE_SIZE);
    const recordCount = new Set(references.map(ref => ref.recordFullName)).size;
    const remaining = references.length - limit;

    const groups = new Map<string, NamedReference[]>();
    for (const ref of expanded ? references.slice(0, limit) : []) {
        const label = ref.namespace || NO_NAMESPACE_LABEL;
        const group = groups.get(label);
        if (group) {
            group.push(ref);
        } else {
            groups.set(label, [ref]);
        }
    }

    return (
        <>
            <button
                type="button"
                className="collapsible-toggle"
                aria-expanded={expanded}
                aria-controls={expanded ? id : undefined}
                onClick={() => setExpanded(!expanded)}
            >
                {expanded ? <DownOutlined aria-hidden /> : <RightOutlined aria-hidden />}
                {` Referenced by ${count(references.length, "field")} in ${count(recordCount, "record")}`}
            </button>
            {expanded && (
                <div id={id} className="type-references-groups">
                    {Array.from(groups, ([label, group]) => (
                        <div key={label}>
                            <div className="type-references-namespace">{label}</div>
                            <Chips references={group} />
                        </div>
                    ))}
                    {remaining > 0 && (
                        <button type="button" className="collapsible-toggle" onClick={() => setLimit(limit + PAGE_SIZE)}>
                            Show {Math.min(remaining, PAGE_SIZE)} more
                        </button>
                    )}
                </div>
            )}
        </>
    );
};

/** The record fields, in any schema file, whose type uses this one. */
const ReferencedBy = ({ fullName }: { fullName: string }): JSX.Element | null => {
    const loaded = useReferences();
    const references = useMemo(
        () => (loaded === "failed" ? undefined : loaded?.get(fullName))
            ?.map(ref => {
                const { namespace, name } = resolveName(ref.recordFullName, undefined, "");
                return { ...ref, namespace, recordName: name };
            })
            // By namespace first: the order of full names would split a namespace around the ones inside it.
            .sort((a, b) => compare(a.namespace, b.namespace) || compare(a.recordName, b.recordName)
                || compare(a.fieldName, b.fieldName)),
        [loaded, fullName],
    );

    if (loaded === "failed") {
        return <p className="type-references type-references-error">References could not be loaded.</p>;
    }
    if (!references?.length) {
        return null;
    }
    return (
        <nav className="type-references" aria-label="Referenced by">
            {references.length > ALWAYS_SHOWN ? (
                <CollapsedReferences references={references} />
            ) : (
                <>
                    <span className="type-references-label">Referenced by:</span>
                    <Chips references={references} />
                </>
            )}
        </nav>
    );
};

export default ReferencedBy;
