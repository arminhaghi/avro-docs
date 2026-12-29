import { DownOutlined, RightOutlined } from "@ant-design/icons";
import { useId, useMemo, useState, type JSX } from "react";
import { Link } from "react-router";
import { findDependencies } from "../schema/dependencies";
import { linkTo, type SchemaContext } from "../schema/describe";
import type { NamedDefinition } from "../schema/types";
import BreakableName from "./BreakableName";

/** Up to this many direct types are simply shown. More are behind a button, as references are. */
const ALWAYS_SHOWN = 8;

const Types = ({ types, context }: { types: NamedDefinition[]; context: SchemaContext }): JSX.Element => (
    <ul className="type-references-list">
        {types.map(({ fullName, name }) => (
            <li key={fullName}>
                {/* Every type here is defined in the file, so there is a page to link to. */}
                <Link className="ref-link" to={linkTo(fullName, context)!} title={fullName}>
                    <BreakableName name={name} />
                </Link>
            </li>
        ))}
    </ul>
);

interface PropsType {
    definition: NamedDefinition;
    context: SchemaContext;
}

/** The named types that a record uses, itself or through other types. */
const DependsOn = ({ definition, context }: PropsType): JSX.Element | null => {
    const id = useId();
    const [expanded, setExpanded] = useState(false);
    const { direct, indirect } = useMemo(() => findDependencies(definition, context.definitions), [definition, context]);

    // Nothing can be reached indirectly without a direct type to go through.
    if (!direct.length) {
        return null;
    }
    const collapsed = direct.length > ALWAYS_SHOWN;
    const toggle = (label: string) => (
        <button
            type="button"
            className="collapsible-toggle"
            aria-expanded={expanded}
            aria-controls={expanded ? id : undefined}
            onClick={() => setExpanded(!expanded)}
        >
            {expanded ? <DownOutlined aria-hidden /> : <RightOutlined aria-hidden />}
            {` ${label}`}
        </button>
    );

    return (
        <nav className="type-references" aria-label="Depends on">
            {collapsed ? (
                toggle(`Depends on ${direct.length + indirect.length} types`)
            ) : (
                <>
                    <span className="type-references-label">Depends on:</span>
                    <Types types={direct} context={context} />
                    {indirect.length > 0 && toggle(`+ ${indirect.length} indirect`)}
                </>
            )}
            {expanded && (
                <div id={id} className="type-references-groups">
                    {collapsed && <Types types={direct} context={context} />}
                    {indirect.length > 0 && (
                        <div>
                            <div className="type-references-namespace">Indirect</div>
                            <Types types={indirect} context={context} />
                        </div>
                    )}
                </div>
            )}
        </nav>
    );
};

export default DependsOn;
