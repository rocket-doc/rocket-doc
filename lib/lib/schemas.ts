import { OpenAPIObject, ReferenceObject, SchemaObject } from 'openapi3-ts/oas31';
import { AsyncMessageEntry, ExtractChannels } from './asyncapi';
import { AsyncAPIObject } from './asyncapi_types';
import { ExtractOperations, ExtractWebhooks, FlattenOperations, Operation } from './operations';
import { GetRef, PointerTokens } from './ref';
import { SpecDocument } from './spec_parsing';

export type SchemaSource = 'openapi' | 'asyncapi';

// A schema listed in the "Schemas" section, OpenAPI and AsyncAPI schemas are merged by name:
//  - a name declared by a single document is kept as is,
//  - a name declared by both documents with the same content (including every schema it references,
//    compared recursively) is listed once, it is then rendered from the OpenAPI document,
//  - a name declared by both documents with different contents is listed twice: the OpenAPI schema keeps
//    its name (and URL), the AsyncAPI one is suffixed with ` (AsyncAPI)` (then ` (AsyncAPI 2)`, ... if taken).
export type SchemaEntry = {
  // Unique name, used in routes
  name: string;
  // Name of the schema in its document(s) `components.schemas`
  originalName: string;
  sources: SchemaSource[];
  schema: SchemaObject | ReferenceObject;
  // Document the schema references are resolved against
  document: SpecDocument;
};

export const asyncAPISchemaSuffix = 'AsyncAPI';

const schemaPointerPrefix = '#/components/schemas/';

export function SchemaRoute(name: string): string {
  return `/schemas/${encodeURIComponent(name)}`;
}

// Stable JSON serialization: object keys are sorted so that key order does not matter
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    return `{${Object.keys(value).sort()
      .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${stableStringify((value as Record<string, unknown>)[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

// Name of the schema targeted by a reference to `#/components/schemas/<name>[/...]`
function schemaNameFromRef(ref: string): string | null {
  if (!ref.startsWith(schemaPointerPrefix)) return null;
  return PointerTokens(ref)[2] ?? null;
}

// Calls `onRef` for every `$ref` found in a JSON value
function walkRefs(value: unknown, onRef: (ref: string) => void, seen = new Set<unknown>()): void {
  if (typeof value !== 'object' || value === null || seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    value.forEach((item) => walkRefs(item, onRef, seen));
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (key === '$ref' && typeof child === 'string') onRef(child);
    else walkRefs(child, onRef, seen);
  }
}

// Names of the schemas directly referenced by a schema
function directSchemaRefs(schema: unknown): Set<string> {
  const names = new Set<string>();
  walkRefs(schema, (ref) => {
    const name = schemaNameFromRef(ref);
    if (name !== null) names.add(name);
  });
  return names;
}

function componentSchemas(document: SpecDocument | null): Record<string, SchemaObject | ReferenceObject> {
  return (document?.components?.schemas ?? {}) as Record<string, SchemaObject | ReferenceObject>;
}

// SharedSchemaNames returns the names declared by both documents which can be merged:
// same content, and every schema they reference (recursively) can be merged too.
export function SharedSchemaNames(openapi: OpenAPIObject, asyncapi: AsyncAPIObject): Set<string> {
  const openapiSchemas = componentSchemas(openapi);
  const asyncapiSchemas = componentSchemas(asyncapi);

  const shared = new Set(
    Object.keys(asyncapiSchemas).filter((name) =>
      Object.prototype.hasOwnProperty.call(openapiSchemas, name)
      && stableStringify(openapiSchemas[name]) === stableStringify(asyncapiSchemas[name]))
  );
  const references = new Map([...shared].map((name) => [name, directSchemaRefs(asyncapiSchemas[name])]));

  // Removing a name may invalidate the names referencing it, iterate until stable
  for (let changed = true; changed;) {
    changed = false;
    for (const name of shared) {
      if ([...references.get(name)!].some((referenced) => !shared.has(referenced))) {
        shared.delete(name);
        changed = true;
      }
    }
  }
  return shared;
}

// MergeSchemas lists the schemas of both documents, see `SchemaEntry` for the merge rules.
// Entries are sorted by name.
export function MergeSchemas(openapi: OpenAPIObject | null, asyncapi: AsyncAPIObject | null): SchemaEntry[] {
  const entries: SchemaEntry[] = Object.entries(componentSchemas(openapi)).map(([name, schema]) => ({
    name,
    originalName: name,
    sources: ['openapi'],
    schema,
    document: openapi!,
  }));

  if (asyncapi) {
    const shared = openapi ? SharedSchemaNames(openapi, asyncapi) : new Set<string>();
    const taken = new Set(entries.map(({ name }) => name));
    const byName = new Map(entries.map((entry) => [entry.name, entry]));

    for (const [name, schema] of Object.entries(componentSchemas(asyncapi))) {
      if (shared.has(name)) {
        byName.get(name)!.sources.push('asyncapi');
        continue;
      }

      let uniqueName = name;
      for (let i = 1; taken.has(uniqueName); i++) {
        uniqueName = `${name} (${asyncAPISchemaSuffix}${i > 1 ? ` ${i}` : ''})`;
      }
      taken.add(uniqueName);
      entries.push({ name: uniqueName, originalName: name, sources: ['asyncapi'], schema, document: asyncapi });
    }
  }

  return entries.sort((a, b) => a.name.localeCompare(b.name));
}

export function FilterSchemas(entries: SchemaEntry[], filter: string): SchemaEntry[] {
  const sanitized = filter.toLowerCase().trim();
  if (sanitized === '') return entries;
  return entries.filter(({ name }) => name.toLowerCase().includes(sanitized));
}

// Schemas reachable from a value: directly referenced ones, then the ones they reference.
// References to other components (responses, parameters, messages, ...) are followed too.
function reachableSchemas(
  value: unknown,
  document: SpecDocument,
  graph: Map<string, Set<string>>
): Set<string> {
  const reached = new Set<string>();
  const followed = new Set<string>();
  const pending: string[] = [];

  const onRef = (ref: string) => {
    const name = schemaNameFromRef(ref);
    if (name !== null) {
      if (!reached.has(name)) {
        reached.add(name);
        pending.push(name);
      }
      return;
    }
    if (followed.has(ref)) return;
    followed.add(ref);
    try {
      walkRefs(GetRef({ $ref: ref }, document)[0], onRef);
    } catch {
      // Unresolvable references are ignored
    }
  };

  walkRefs(value, onRef);
  while (pending.length) {
    graph.get(pending.pop()!)?.forEach(onRef);
  }
  return reached;
}

// References found in each schema of a document, computed once to walk the schemas graph
function schemaGraph(document: SpecDocument): Map<string, Set<string>> {
  return new Map(
    Object.entries(componentSchemas(document)).map(([name, schema]) => {
      const refs = new Set<string>();
      walkRefs(schema, (ref) => refs.add(ref));
      return [name, refs];
    })
  );
}

type UsageIndex<T> = Map<string, T[]>;

function addUsage<T>(index: UsageIndex<T>, names: Set<string>, usage: T) {
  names.forEach((name) => {
    if (!index.has(name)) index.set(name, []);
    index.get(name)!.push(usage);
  });
}

const openapiUsages = new WeakMap<OpenAPIObject, UsageIndex<Operation>>();
const asyncapiUsages = new WeakMap<AsyncAPIObject, UsageIndex<AsyncMessageEntry>>();

// Index of the REST operations (and webhooks) using each schema, built once per document
function openapiUsageIndex(spec: OpenAPIObject): UsageIndex<Operation> {
  let index = openapiUsages.get(spec);
  if (!index) {
    index = new Map();
    const graph = schemaGraph(spec);
    for (const operation of [
      ...FlattenOperations(ExtractOperations(spec)),
      ...FlattenOperations(ExtractWebhooks(spec)),
    ]) {
      addUsage(index, reachableSchemas(operation, spec, graph), operation);
    }
    openapiUsages.set(spec, index);
  }
  return index;
}

// Index of the AsyncAPI messages using each schema, built once per document
function asyncapiUsageIndex(spec: AsyncAPIObject): UsageIndex<AsyncMessageEntry> {
  let index = asyncapiUsages.get(spec);
  if (!index) {
    index = new Map();
    const graph = schemaGraph(spec);
    for (const message of ExtractChannels(spec).flatMap(({ messages }) => messages)) {
      addUsage(index, reachableSchemas(message.message, spec, graph), message);
    }
    asyncapiUsages.set(spec, index);
  }
  return index;
}

export type SchemaUsages = {
  operations: Operation[];
  messages: AsyncMessageEntry[];
};

// SchemaUsages lists the REST operations and AsyncAPI messages using a schema, directly or through other schemas
export function SchemaUsages(
  entry: SchemaEntry,
  openapi: OpenAPIObject | null,
  asyncapi: AsyncAPIObject | null
): SchemaUsages {
  return {
    operations: openapi && entry.sources.includes('openapi')
      ? openapiUsageIndex(openapi).get(entry.originalName) ?? []
      : [],
    messages: asyncapi && entry.sources.includes('asyncapi')
      ? asyncapiUsageIndex(asyncapi).get(entry.originalName) ?? []
      : [],
  };
}
