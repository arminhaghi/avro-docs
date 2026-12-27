import { CheckOutlined, CopyOutlined } from "@ant-design/icons";
import { Segmented } from "antd";
import { useEffect, useRef, useState, type JSX, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { useSchemaIndex, useTabTitle } from "../context/data";
import type { FieldReference } from "../schema/collect";
import { resolveName } from "../schema/names";
import { NamedDefinition, stringOrEmpty } from "../schema/types";
import { recordVisit, SavedPage } from "../storage/savedPages";
import { copyText } from "../utils/copyText";
import Collapsible from "./Collapsible";
import CopySchemaButton from "./CopySchemaButton";
import FavoriteButton from "./FavoriteButton";
import JsonView from "./JsonView";
import Markdown from "./Markdown";
import PageTitle from "./PageTitle";

interface PropsType {
    definition: NamedDefinition;
    /** How this page is remembered. */
    page: SavedPage;
    /** The type's schema as text: what the JSON view shows and what is copied. */
    json: string;
    /** Record fields inside the same file that directly use this type. */
    references?: FieldReference[];
    /** The documentation view of the type. */
    children: ReactNode;
}

const views = [{ label: "Docs", value: "docs" }, { label: "JSON", value: "json" }];

const CopyFqnButton = ({ value }: { value: string }): JSX.Element => {
    const [copied, setCopied] = useState(false);
    const timerRef = useRef<number>(undefined);

    useEffect(() => () => window.clearTimeout(timerRef.current), []);

    const copy = async () => {
        window.clearTimeout(timerRef.current);
        try {
            await copyText(value);
        } catch {
            return;
        }
        setCopied(true);
        timerRef.current = window.setTimeout(() => setCopied(false), 1500);
    };

    return (
        <>
            <button
                type="button"
                className={copied ? "copy-fqn is-copied" : "copy-fqn"}
                aria-label={copied ? "Copied fully qualified name" : "Copy fully qualified name"}
                title={copied ? "Copied" : "Copy fully qualified name"}
                onClick={copy}
            >
                {copied ? <CheckOutlined aria-hidden /> : <CopyOutlined aria-hidden />}
            </button>
            <span className="visually-hidden" role="status">{copied ? "Fully qualified name copied" : ""}</span>
        </>
    );
};

function readAliases(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.length > 0) : [];
}

function referenceLink(ref: FieldReference, source: string): string {
    const params = new URLSearchParams();
    if (ref.recordFullName !== source) {
        params.set("source", source);
    }
    if (ref.fieldName) {
        params.set("field", ref.fieldName);
    }
    const qs = params.toString();
    return `/${ref.recordFullName}${qs ? `?${qs}` : ""}`;
}

/** A type's page: what all kinds of type share, around the body of the chosen view. */
const TypePage = ({ definition, page, json, references, children }: PropsType): JSX.Element => {
    const index = useSchemaIndex();
    // The view is part of the URL, so that it can be linked to and Back returns to the other one.
    const [searchParams, setSearchParams] = useSearchParams();
    const view = searchParams.get("view") === "json" ? "json" : "docs";

    const changeView = (next: string) => setSearchParams(current => {
        const params = new URLSearchParams(current);
        if (next === "json") {
            params.set("view", next);
        } else {
            params.delete("view");
        }
        return params;
    });

    useTabTitle(definition.name);
    const doc = stringOrEmpty(definition.schema.doc);
    const aliases = readAliases(definition.schema.aliases);

    // This is only rendered when a type is shown, which is what counts as a visit.
    const { fullName, source, kind } = page;
    useEffect(() => {
        recordVisit({ fullName, source, kind });
    }, [fullName, source, kind]);

    const isNested = Boolean(source && source !== definition.fullName);
    const sourceEntry = source ? index.get(source) : undefined;
    const sourceShortName = source ? (sourceEntry?.name ?? resolveName(source, undefined, "").name) : "";

    return (
        <div className="type-page">
            {isNested && source && sourceEntry && (
                <nav className="type-breadcrumb" aria-label="Schema location">
                    Defined in <Link to={`/${source}`} className="doc-link">{sourceShortName}</Link>
                </nav>
            )}
            <PageTitle
                name={definition.name}
                kind={definition.kind}
                toggle={<FavoriteButton page={page} name={definition.name} />}
            >
                <CopySchemaButton text={json} />
                <Segmented aria-label="View" options={views} value={view} onChange={changeView} />
            </PageTitle>
            <div className="type-meta">
                <p className="type-fqn">
                    Fully qualified name: <strong>{definition.fullName}</strong>
                    <CopyFqnButton value={definition.fullName} />
                </p>
                {aliases.length > 0 && (
                    <p className="type-aliases">
                        Aliases: {aliases.map(alias => <code key={alias}>{alias}</code>)}
                    </p>
                )}
            </div>
            {isNested && source && references && references.length > 0 && (
                <nav className="type-references" aria-label="Referenced by">
                    <span className="type-references-label">Referenced by:</span>
                    <ul className="type-references-list">
                        {references.map(ref => (
                            <li key={`${ref.recordFullName}.${ref.fieldName}`}>
                                <Link
                                    className="ref-link"
                                    to={referenceLink(ref, source)}
                                    title={`${ref.recordFullName}${ref.fieldName ? `.${ref.fieldName}` : ""}`}
                                >
                                    {ref.fieldName ? `${ref.recordName}.${ref.fieldName}` : ref.recordName}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </nav>
            )}
            {doc && (
                <Collapsible lines={7} className="type-doc">
                    <Markdown text={doc} />
                </Collapsible>
            )}
            {view === "json" ? (
                <>
                    {isNested && (
                        <p className="json-banner">
                            Standalone schema extracted from{" "}
                            {sourceEntry ? (
                                <Link to={`/${source}`} className="doc-link">{sourceShortName}</Link>
                            ) : (
                                sourceShortName
                            )}
                            .
                        </p>
                    )}
                    <JsonView json={json} />
                </>
            ) : children}
        </div>
    );
};

export default TypePage;
