/** Which record fields use each type, across all schema files: built with the index, and read by the app as schema-references.json. */
import { collectNamedTypes, fieldsOf, fieldTypeNames } from "./collect";
import { compare, IndexEntry, SchemaFile } from "./schemaIndex";
import { isObject, stringOrEmpty } from "./types";

export interface FieldReference {
    recordFullName: string;
    fieldName: string;
    /** The top-level type of the file to show the record from. Absent when the record's own file will do. */
    source?: string;
}

/** The fields that use a type, by the type's full name. */
export type References = ReadonlyMap<string, FieldReference[]>;

/** Per target, per record, per field: the `source` of the reference, or "" for the record's own file. */
export interface ReferencesFile {
    references: { [target: string]: { [record: string]: { [field: string]: string } } };
}

type FieldSources = Map<string, string>;

function getOrAdd<T>(map: Map<string, T>, key: string, create: () => T): T {
    let value = map.get(key);
    if (value === undefined) {
        value = create();
        map.set(key, value);
    }
    return value;
}

// fromEntries defines every key as a property of the object itself, also one such as "__proto__".
function sortedObject<T, R>(map: Map<string, T>, convert: (value: T) => R): { [key: string]: R } {
    return Object.fromEntries(Array.from(map).sort(([a], [b]) => compare(a, b)).map(([key, value]) => [key, convert(value)]));
}

/** `entries` is the index of the same files, which says which of them count. */
export function buildReferences(files: SchemaFile[], entries: IndexEntry[]): ReferencesFile {
    const contents = new Map(files.map(file => [file.path, file.content]));
    const uses = new Map<string, Map<string, FieldSources>>();

    // In path order, so that the first file that has a reference is the one it links to.
    for (const { fullName: topLevel, path } of [...entries].sort((a, b) => compare(a.path, b.path))) {
        const definitions = collectNamedTypes(JSON.parse(contents.get(path)!.replace(/^\uFEFF/, "")));
        for (const record of definitions.values()) {
            if (record.kind !== "record") {
                continue;
            }
            // Copies of a record can differ, so its own file only serves the references that it has itself.
            const source = record.fullName === topLevel ? "" : topLevel;
            for (const field of fieldsOf(record)) {
                const fieldName = stringOrEmpty(field.name);
                for (const target of fieldTypeNames(field.type, record.namespace)) {
                    if (target === record.fullName || !definitions.has(target)) {
                        continue;
                    }
                    const records = getOrAdd(uses, target, () => new Map<string, FieldSources>());
                    const fields = getOrAdd(records, record.fullName, (): FieldSources => new Map());
                    if (source === "" || !fields.has(fieldName)) {
                        fields.set(fieldName, source);
                    }
                }
            }
        }
    }

    return {
        references: sortedObject(uses, records => sortedObject(records, fields => sortedObject(fields, source => source))),
    };
}

/** What a parsed schema-references.json holds, or undefined if the value is not a list of references. */
export function readReferences(value: unknown): References | undefined {
    if (!isObject(value) || !isObject(value.references)) {
        return undefined;
    }
    // A Map, so that looking up a type called "constructor" finds nothing but what the file holds.
    const references = new Map<string, FieldReference[]>();
    for (const [target, records] of Object.entries(value.references)) {
        if (!isObject(records)) {
            return undefined;
        }
        const list: FieldReference[] = [];
        for (const [recordFullName, fields] of Object.entries(records)) {
            if (!isObject(fields)) {
                return undefined;
            }
            for (const [fieldName, source] of Object.entries(fields)) {
                if (typeof source !== "string") {
                    return undefined;
                }
                list.push({ recordFullName, fieldName, source: source || undefined });
            }
        }
        references.set(target, list);
    }
    return references;
}
