import type { JSX } from "react";
import { logicalTypeLabel } from "../schema/describe";
import type { NamedDefinition } from "../schema/types";

/** The body of a fixed type's page: its size and optional logical type. */
const Fixed = ({ definition }: { definition: NamedDefinition }): JSX.Element => {
    const size = definition.schema.size;
    const logical = logicalTypeLabel(definition.schema);
    const unit = size === 1 ? "byte" : "bytes";

    return (
        <dl className="fixed-card">
            <div className="fixed-card-row">
                <dt>Size</dt>
                <dd>{typeof size === "number" ? `${size} ${unit}` : String(size)}</dd>
            </div>
            {logical && (
                <div className="fixed-card-row">
                    <dt>Logical type</dt>
                    <dd>{logical}</dd>
                </div>
            )}
        </dl>
    );
};

export default Fixed;
