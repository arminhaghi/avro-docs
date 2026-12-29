import { useId, useMemo, useState, type JSX } from "react";
import { Link } from "react-router";
import { findDependencies } from "../schema/dependencies";
import { linkTo, type SchemaContext } from "../schema/describe";
import type { NamedDefinition } from "../schema/types";
import BreakableName from "./BreakableName";
import ReferencePanel, { PanelToggle } from "./ReferencePanel";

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
    const labelId = useId();
    const [expanded, setExpanded] = useState(false);
    const { direct, indirect } = useMemo(() => findDependencies(definition, context.definitions), [definition, context]);

    // Nothing can be reached indirectly without a direct type to go through.
    if (!direct.length) {
        return null;
    }
    const collapsed = direct.length > ALWAYS_SHOWN;
    const toggle = (text: string) => (
        <PanelToggle labelId={labelId} panelId={id} expanded={expanded} onToggle={() => setExpanded(!expanded)}>
            {text}
        </PanelToggle>
    );

    return (
        <nav className="type-references" aria-label="Depends on">
            <span id={labelId} className="type-references-label">Depends on:</span>
            {collapsed ? (
                toggle(`${direct.length + indirect.length} types`)
            ) : (
                <div className="type-references-shown">
                    <Types types={direct} context={context} />
                    {indirect.length > 0 && toggle(`+ ${indirect.length} indirect`)}
                </div>
            )}
            {expanded && (
                <ReferencePanel id={id}>
                    {collapsed && <Types types={direct} context={context} />}
                    {indirect.length > 0 && (
                        <div>
                            <div className="type-references-namespace">Indirect</div>
                            <Types types={indirect} context={context} />
                        </div>
                    )}
                </ReferencePanel>
            )}
        </nav>
    );
};

export default DependsOn;
