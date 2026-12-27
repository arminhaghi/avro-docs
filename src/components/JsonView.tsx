import { Fragment, useMemo, type JSX, type ReactNode } from "react";

const JSON_TOKEN = /"(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\b(?:true|false|null)\b/g;

function highlightJson(json: string): ReactNode[] {
    const nodes: ReactNode[] = [];
    let cursor = 0;
    let index = 0;

    for (const match of json.matchAll(JSON_TOKEN)) {
        const start = match.index ?? 0;
        if (start > cursor) {
            nodes.push(<Fragment key={index++}>{json.slice(cursor, start)}</Fragment>);
        }
        const token = match[0];
        let className: string;
        if (token.startsWith("\"")) {
            const after = json.slice(start + token.length).match(/^\s*:/);
            className = after ? "json-key" : "json-string";
        } else if (token === "true" || token === "false" || token === "null") {
            className = "json-literal";
        } else {
            className = "json-number";
        }
        nodes.push(<span key={index++} className={className}>{token}</span>);
        cursor = start + token.length;
    }
    if (cursor < json.length) {
        nodes.push(<Fragment key={index}>{json.slice(cursor)}</Fragment>);
    }
    return nodes;
}

/** Displays formatted JSON with lightweight token highlighting, preserving exact textContent. */
const JsonView = ({ json }: { json: string }): JSX.Element => {
    const content = useMemo(() => highlightJson(json), [json]);

    return (
        <pre className="schema-json">
            <code>{content}</code>
        </pre>
    );
};

export default JsonView;
