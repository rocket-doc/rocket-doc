import { OpenAPIObject } from 'openapi3-ts/oas31';
import { AsyncAPIObject } from './asyncapi_types';
import { StableStringify } from './json';
import { EncodePointerToken, IsBrokenRefError, PointerTokens, ResolvePointer } from './ref';

type RefObject = Record<string, unknown> & { $ref: string };

function isRefObject(value: unknown): value is RefObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && typeof (value as Record<string, unknown>).$ref === 'string';
}

function hasOwn(object: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(object, key);
}

// SplitRef splits a reference into the URI of its document (empty for a local reference) and its fragment (`#/...`)
export function SplitRef(ref: string): { uri: string; fragment: string } {
  const index = ref.indexOf('#');
  return index < 0 ? { uri: ref, fragment: '' } : { uri: ref.slice(0, index), fragment: ref.slice(index) };
}

export function IsExternalRef(ref: string): boolean {
  return SplitRef(ref).uri !== '';
}

// Where each document comes from: the absolute URL it was fetched from, or the name of the imported file
export type DocumentLocations = { openapi?: string; asyncapi?: string };

function parseURL(url: string, base?: string): URL | null {
  try {
    return new URL(url, base);
  } catch {
    return null;
  }
}

// Last segment of a path or URL, without query nor fragment
function fileName(location: string): string {
  const path = location.split(/[?#]/)[0];
  return path.slice(path.lastIndexOf('/') + 1);
}

// TargetsOpenAPI tells whether the URI part of a reference of the AsyncAPI document designates the OpenAPI document:
// - both documents fetched: the URI resolved against the AsyncAPI document URL is the OpenAPI document URL, queries ignored
//   (`doc.json` from `https://api.example.com/v1/asyncapi.json` targets `https://api.example.com/v1/doc.json?filter=1`),
// - otherwise, eg. imported files: the URI names the OpenAPI file.
export function TargetsOpenAPI(uri: string, locations: DocumentLocations): boolean {
  if (uri === '' || !locations.openapi) return false;

  const openapiURL = parseURL(locations.openapi);
  const asyncapiURL = locations.asyncapi ? parseURL(locations.asyncapi) : null;
  if (openapiURL && asyncapiURL) {
    const target = parseURL(uri, asyncapiURL.href);
    return target !== null && target.origin === openapiURL.origin && target.pathname === openapiURL.pathname;
  }

  const name = fileName(uri);
  return name !== '' && name === fileName(locations.openapi);
}

function hasExternalRefs(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  if (isRefObject(value) && IsExternalRef(value.$ref)) return true;
  return Object.values(value).some(hasExternalRefs);
}

// Copies a JSON value, every reference object (its other fields rewritten first) is replaced by `mapRef` result
function rewriteRefs(value: unknown, mapRef: (ref: RefObject) => unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => rewriteRefs(item, mapRef));
  if (typeof value !== 'object' || value === null) return value;

  const copy = Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, key === '$ref' ? child : rewriteRefs(child, mapRef)])
  );
  return isRefObject(copy) ? mapRef(copy) : copy;
}

function schemaPointer(name: string, path: string[]): string {
  return ['#', 'components', 'schemas', name, ...path].map((token, i) => (i === 0 ? token : EncodePointerToken(token))).join('/');
}

// ResolveExternalRefs resolves the external references of an AsyncAPI document which target the OpenAPI document loaded
// alongside (`doc.json#/components/schemas/Pet`, see TargetsOpenAPI) against it, nothing is fetched.
// It returns a copy of the AsyncAPI document in which:
// - a reference to an OpenAPI schema becomes a local reference, the schema (and the schemas it references) being
//   added to `components.schemas` under the same name. Their content is the OpenAPI one, so the "Schemas" section
//   lists them once (see MergeSchemas). A name the AsyncAPI document already declares with another content is
//   imported as `<name> (OpenAPI)`;
// - a reference to another part of the OpenAPI document is replaced by its target.
// References which cannot be resolved (no OpenAPI document, another document, unknown target, circular chain) are kept
// as they are, and rendered as broken references. The document is returned as is when it has no external reference.
export function ResolveExternalRefs(
  asyncapi: AsyncAPIObject | null,
  openapi: OpenAPIObject | null,
  locations: DocumentLocations,
): AsyncAPIObject | null {
  if (!asyncapi || !openapi || !hasExternalRefs(asyncapi)) return asyncapi;

  const openapiSchemas = (openapi.components?.schemas ?? {}) as Record<string, unknown>;
  const asyncapiSchemas = (asyncapi.components?.schemas ?? {}) as Record<string, unknown>;
  const imported: Record<string, unknown> = {};
  // Name of each OpenAPI schema in the resolved AsyncAPI document
  const names = new Map<string, string>();

  const importSchema = (name: string, uri: string): string => {
    let local = names.get(name);
    if (local !== undefined) return local;

    if (hasOwn(asyncapiSchemas, name) && StableStringify(asyncapiSchemas[name]) === StableStringify(openapiSchemas[name])) {
      names.set(name, name);
      return name;
    }
    local = name;
    for (let i = 1; hasOwn(asyncapiSchemas, local) || hasOwn(imported, local); i++) {
      local = i === 1 ? `${name} (OpenAPI)` : `${name} (OpenAPI ${i})`;
    }
    names.set(name, local);
    imported[local] = null; // Reserves the name, the schema may reference itself
    imported[local] = rewriteRefs(openapiSchemas[name], (ref) => fromOpenAPI(ref, uri, []));
    return local;
  };

  // Maps a reference whose fragment is relative to the OpenAPI document, `uri` being the OpenAPI document URI
  // used by the AsyncAPI document. `stack` holds the inlined fragments, to detect circular chains.
  const fromOpenAPI = (ref: RefObject, uri: string, stack: string[]): unknown => {
    const { uri: refUri, fragment } = SplitRef(ref.$ref);
    if (refUri !== '') return ref;

    const [components, schemas, name, ...path] = PointerTokens(fragment);
    if (components === 'components' && schemas === 'schemas' && name !== undefined && hasOwn(openapiSchemas, name)) {
      return { ...ref, $ref: schemaPointer(importSchema(name, uri), path) };
    }

    const unresolved = { ...ref, $ref: `${uri}${fragment}` };
    if (stack.includes(fragment)) return unresolved;
    try {
      const target = ResolvePointer(fragment, openapi);
      return rewriteRefs(target, (nested) => fromOpenAPI(nested, uri, [...stack, fragment]));
    } catch (error) {
      if (IsBrokenRefError(error)) return unresolved;
      throw error;
    }
  };

  const resolved = rewriteRefs(asyncapi, (ref) => {
    const { uri, fragment } = SplitRef(ref.$ref);
    if (!TargetsOpenAPI(uri, locations)) return ref;
    return fromOpenAPI({ ...ref, $ref: fragment }, uri, []);
  }) as AsyncAPIObject;

  if (Object.keys(imported).length === 0) return resolved;
  return {
    ...resolved,
    components: { ...resolved.components, schemas: { ...resolved.components?.schemas, ...imported } },
  } as AsyncAPIObject;
}
