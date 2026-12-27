import { fieldsOf, toNamedDefinition } from "./collect";
import { describeType, SchemaContext, TypeDescription } from "./describe";
import { isPrimitiveName, resolveReference } from "./names";
import { isObject, NamedDefinition, stringOrEmpty } from "./types";

export interface EnumRow {
    key: string;
    option: {
        title: string;
        default: boolean;
    };
}

export interface FieldRow {
    key: string;
    name: string;
    aliases?: string[];
    type: TypeDescription;
    defaultValue: string;
    doc: string;
    /** Set when the field's type comes down to an enum defined in this file. */
    enumRows?: EnumRow[];
    /** Documentation of that enum, if any. */
    enumDoc?: string;
    /** Fields of the record the field's type comes down to; shown as an expandable nested table. */
    children?: FieldRow[];
}

export function buildEnumRows(definition: NamedDefinition): EnumRow[] {
    const { symbols, default: defaultSymbol } = definition.schema;
    if (!Array.isArray(symbols)) {
        return [];
    }
    return symbols.map((symbol, index) => ({
        key: `${symbol}-${index}`,
        option: {
            title: String(symbol),
            default: symbol === defaultSymbol,
        },
    }));
}

/** The named type that a type names or defines directly (not through an array, map or union). */
function definitionOf(type: unknown, namespace: string, context: SchemaContext): NamedDefinition | undefined {
    if (typeof type === "string") {
        return isPrimitiveName(type) ? undefined : context.definitions.get(resolveReference(type, namespace));
    }
    if (!isObject(type) || type.type === "array" || type.type === "map") {
        return undefined;
    }
    return toNamedDefinition(type, namespace) ?? definitionOf(type.type, namespace, context);
}

const isNull = (type: unknown): boolean => type === "null" || (isObject(type) && type.type === "null");

/** The single named type left after unwrapping arrays, maps and unions with null, if there is one. */
function nestedNamed(type: unknown, namespace: string, context: SchemaContext): NamedDefinition | undefined {
    if (Array.isArray(type)) {
        const branches = type.filter(branch => !isNull(branch));
        return branches.length === 1 ? nestedNamed(branches[0], namespace, context) : undefined;
    }
    if (isObject(type) && !toNamedDefinition(type, namespace)) {
        const inner = type.type === "array" ? type.items : type.type === "map" ? type.values : type.type;
        return nestedNamed(inner, namespace, context);
    }
    return definitionOf(type, namespace, context);
}

/** Whether any of the fields, or of the fields nested in them, has a default. */
export const hasDefault = (rows: FieldRow[]): boolean =>
    rows.some(row => row.defaultValue !== "" || hasDefault(row.children ?? []));

function aliasesOf(value: unknown): string[] | undefined {
    if (!Array.isArray(value)) {
        return undefined;
    }
    const names = value.filter((item): item is string => typeof item === "string" && item.length > 0);
    return names.length ? names : undefined;
}

/** Table rows for the fields of a record. Does not modify the schema. */
export function buildFieldRows(record: NamedDefinition, context: SchemaContext): FieldRow[] {
    // `ancestors` holds the records on the path to this one; they are not expanded again, which ends recursion.
    const build = (current: NamedDefinition, ancestors: ReadonlySet<string>, parentKey: string): FieldRow[] =>
        fieldsOf(current).map((field, index) => {
            const name = stringOrEmpty(field.name);
            const key = `${parentKey}${name}-${index}`;
            const nested = nestedNamed(field.type, current.namespace, context);
            const isEnum = nested?.kind === "enum";
            const children = nested?.kind === "record" && !ancestors.has(nested.fullName)
                ? build(nested, new Set(Array.from(ancestors).concat(nested.fullName)), `${key}/`)
                : [];

            return {
                key,
                name,
                aliases: aliasesOf(field.aliases),
                type: describeType(field.type, current.namespace, context),
                defaultValue: field.default === undefined ? "" : JSON.stringify(field.default),
                doc: stringOrEmpty(field.doc),
                enumRows: isEnum ? buildEnumRows(nested) : undefined,
                enumDoc: isEnum ? stringOrEmpty(nested.schema.doc) || undefined : undefined,
                children: children.length ? children : undefined,
            };
        });

    return build(record, new Set([record.fullName]), "");
}
