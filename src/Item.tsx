import { Spin } from "antd";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type JSX } from "react";
import { useParams, useLocation, useNavigationType } from "react-router";
import Enum from "./components/Enum";
import ErrorBoundary from "./components/ErrorBoundary";
import Fixed from "./components/Fixed";
import Record from "./components/Record";
import SchemaError from "./components/SchemaError";
import TypePage from "./components/TypePage";
import { useSchemaIndex } from "./context/data";
import { collectNamedTypes, findReferences, toNamedDefinition } from "./schema/collect";
import { SchemaIndex, schemaUrl } from "./schema/schemaIndex";
import { standaloneSchema } from "./schema/standalone";

/** Loaded schema JSON per index instance, so moving between types in one file does not refetch it. */
const schemaCache = new WeakMap<SchemaIndex, Map<string, unknown>>();

function getCachedSchema(index: SchemaIndex, path: string): unknown {
    return schemaCache.get(index)?.get(path);
}

function setCachedSchema(index: SchemaIndex, path: string, schema: unknown): void {
    let entries = schemaCache.get(index);
    if (!entries) {
        entries = new Map();
        schemaCache.set(index, entries);
    }
    entries.set(path, schema);
}

interface PageProps {
    item: string;
    source: string | undefined;
}

type LoadState =
    | { status: "loading" }
    | { status: "loaded"; schema: unknown }
    | { status: "failed"; message: string };

const NOT_FOUND = "Schema not found";
const UNREADABLE = "Schema could not be loaded";

/** Turns a loaded file into what the page shows, or undefined if the file is not a schema. */
function readSchema(schema: unknown, { item, source }: PageProps) {
    const topLevel = toNamedDefinition(schema, "");
    if (!topLevel) {
        return undefined;
    }
    const definitions = collectNamedTypes(schema);
    const definition = source ? definitions.get(item) : topLevel;
    // The whole file for its top-level type; a nested type as a schema of its own.
    const shown = definition && (definition.schema === schema ? schema : standaloneSchema(schema, definition.fullName));
    const references = definition
        ? findReferences(schema, definition.fullName).filter(ref => ref.recordFullName !== definition.fullName)
        : [];
    return {
        definition,
        json: JSON.stringify(shown, null, 2),
        context: { sourceName: source ?? item, definitions },
        references,
    };
}

/** Loads and shows one type. Remounted on every navigation, so it never carries state over. */
const SchemaPage = ({ item, source }: PageProps): JSX.Element => {
    const index = useSchemaIndex();
    const path = index.get(source ?? item)?.path;
    const cached = path === undefined ? undefined : getCachedSchema(index, path);
    const [state, setState] = useState<LoadState>(() =>
        cached !== undefined ? { status: "loaded", schema: cached } : { status: "loading" },
    );

    useEffect(() => {
        if (path === undefined || cached !== undefined) {
            return;
        }
        // Aborting on cleanup also makes sure a late response is ignored.
        const controller = new AbortController();
        const load = async () => {
            try {
                const response = await fetch(schemaUrl(import.meta.env.BASE_URL, path), {
                    headers: { Accept: "application/json" },
                    signal: controller.signal,
                });
                if (!response.ok) {
                    if (!controller.signal.aborted) {
                        setState({ status: "failed", message: NOT_FOUND });
                    }
                    return;
                }
                const schema: unknown = await response.json();
                if (!controller.signal.aborted) {
                    setCachedSchema(index, path, schema);
                    setState({ status: "loaded", schema });
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    console.error(error);
                    setState({ status: "failed", message: UNREADABLE });
                }
            }
        };
        load();
        return () => controller.abort();
    }, [index, path, cached]);

    const page = useMemo(
        () => state.status === "loaded" ? readSchema(state.schema, { item, source }) : undefined,
        [state, item, source],
    );

    if (path === undefined) {
        return <SchemaError message={NOT_FOUND} detail={`There is no schema file for ${source ?? item}.`} />;
    }
    if (state.status === "loading") {
        return (
            <div className="schema-loading" role="status" aria-label="Loading schema">
                <Spin size="large" />
            </div>
        );
    }
    if (state.status === "failed") {
        return <SchemaError message={state.message} detail={path} />;
    }
    if (!page) {
        return <SchemaError message={UNREADABLE} detail={`${path} does not define a named type.`} />;
    }

    const { definition, context, json, references } = page;
    if (!definition) {
        return <SchemaError message={NOT_FOUND} detail={`${item} is not defined in ${path}.`} />;
    }
    const body = () => {
        switch (definition.kind) {
        case "enum":
            return <Enum definition={definition} />;
        case "fixed":
            return <Fixed definition={definition} />;
        default:
            return <Record definition={definition} context={context} />;
        }
    };
    const saved = { fullName: item, source, kind: definition.kind };
    return <TypePage definition={definition} page={saved} json={json} references={references}>{body()}</TypePage>;
};

const Item = (): JSX.Element => {
    // The route that renders this page always has the parameter.
    const item = useParams<{ item: string }>().item!;
    const source = new URLSearchParams(useLocation().search).get("source") || undefined;
    const page = `${item}?${source ?? ""}`;
    const navigationType = useNavigationType();
    const shownPageRef = useRef<string>(undefined);

    // A cached schema is shown at once, so no loading state collapses the page and resets the scroll.
    // Back, Forward and the first load (POP) are left to the browser's own restoration.
    useLayoutEffect(() => {
        if (shownPageRef.current !== page && navigationType !== "POP") {
            window.scrollTo(0, 0);
        }
        shownPageRef.current = page;
    }, [page, navigationType]);

    return (
        <ErrorBoundary key={page}>
            <SchemaPage item={item} source={source} />
        </ErrorBoundary>
    );
};

export default Item;
