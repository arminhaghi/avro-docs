import { DownOutlined } from "@ant-design/icons";
import { useId, type JSX, type ReactNode, type Ref } from "react";

interface ToggleProps {
    /** The row's label, which the chip is named with: a count alone does not say of what. */
    labelId: string;
    /** The panel that the chip opens. */
    panelId: string;
    expanded: boolean;
    onToggle: () => void;
    children: ReactNode;
}

/** A chip that opens and closes a panel under its row. */
export const PanelToggle = ({ labelId, panelId, expanded, onToggle, children }: ToggleProps): JSX.Element => {
    const id = useId();
    return (
        <button
            type="button"
            id={id}
            className="chip-button"
            aria-labelledby={`${labelId} ${id}`}
            aria-expanded={expanded}
            aria-controls={expanded ? panelId : undefined}
            onClick={onToggle}
        >
            {children}
            <DownOutlined className="chip-chevron" aria-hidden />
        </button>
    );
};

interface PanelProps {
    id: string;
    /** What stays in place above the list. */
    header?: ReactNode;
    /** The part that scrolls. */
    listRef?: Ref<HTMLDivElement>;
    children: ReactNode;
}

/** The long list of a row, in a box that scrolls by itself, so that it does not push the page away. */
const ReferencePanel = ({ id, header, listRef, children }: PanelProps): JSX.Element => (
    <div id={id} className="type-references-panel">
        {header}
        <div ref={listRef} className="type-references-scroll">{children}</div>
    </div>
);

export default ReferencePanel;
