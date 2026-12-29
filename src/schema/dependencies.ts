/** Which named types a record uses, from the schema file that the page has already loaded. */
import { fieldsOf, fieldTypeNames } from "./collect";
import { compare } from "./schemaIndex";
import { NamedDefinition } from "./types";

export interface Dependencies {
    /** Used by the record's own fields. */
    direct: NamedDefinition[];
    /** Reached only through those. */
    indirect: NamedDefinition[];
}

const byName = (a: NamedDefinition, b: NamedDefinition): number => compare(a.name, b.name) || compare(a.fullName, b.fullName);

/** The full names used by the fields of a record; an enum or a fixed type uses nothing. */
function usedBy(type: NamedDefinition): string[] {
    return type.kind === "record"
        ? fieldsOf(type).flatMap(field => Array.from(fieldTypeNames(field.type, type.namespace)))
        : [];
}

/** `definitions` are the named types of the record's file. A name that is not among them is left out. */
export function findDependencies(record: NamedDefinition, definitions: ReadonlyMap<string, NamedDefinition>): Dependencies {
    // Each type is taken once, and the record itself never, which ends recursion.
    const seen = new Set([record.fullName]);
    const take = (names: string[]): NamedDefinition[] => names.flatMap(name => {
        const definition = definitions.get(name);
        if (!definition || seen.has(name)) {
            return [];
        }
        seen.add(name);
        return [definition];
    });

    const direct = take(usedBy(record));
    const found = [...direct];
    // The loop goes on to what it adds, and so reaches every type however deep.
    for (const type of found) {
        found.push(...take(usedBy(type)));
    }
    return { direct: direct.sort(byName), indirect: found.slice(direct.length).sort(byName) };
}
