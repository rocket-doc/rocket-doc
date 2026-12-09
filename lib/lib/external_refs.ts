import { OpenAPIObject } from 'openapi3-ts/oas31';
import type { AuthInformations } from '@/components/SecurityRequirement/schemes';
import { AsyncAPIObject } from './asyncapi_types';
import { StableStringify } from './json';
import { EncodePointerToken, IsBrokenRefError, PointerTokens, ResolvePointer } from './ref';
import { ParseSpecContent } from './spec_parsing';

type RefObject = Record<string, unknown> & { $ref: string };

function isRefObject(value: unknown): value is RefObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && typeof (value as Record<string, unknown>).$ref === 'string';
}

function hasOwn(object: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(object, key);
}

export function SplitRef(ref: string): { uri: string; fragment: string } {
  const index = ref.indexOf('#');
  return index < 0 ? { uri: ref, fragment: '' } : { uri: ref.slice(0, index), fragment: ref.slice(index) };
}

export function IsExternalRef(ref: string): boolean {
  return SplitRef(ref).uri !== '';
}

export type DocumentLocations = { openapi?: string; asyncapi?: string };

export type ExternalDocuments = Map<string, unknown>;

function parseURL(url: string, base?: string): URL | null {
  try {
    return new URL(url, base);
  } catch {
    return null;
  }
}

function fileName(location: string): string {
  const path = location.split(/[?#]/)[0];
  return path.slice(path.lastIndexOf('/') + 1);
}

function withoutFragment(url: URL): string {
  return url.href.split('#')[0];
}

export function TargetsOpenAPI(uri: string, locations: DocumentLocations): boolean {
  if (uri === '' || !locations.openapi) return false;

  const openapiURL = parseURL(locations.openapi);
  const baseURL = locations.asyncapi ? parseURL(locations.asyncapi) : null;
  if (openapiURL && baseURL) {
    const target = parseURL(uri, baseURL.href);
    return target !== null && target.origin === openapiURL.origin && target.pathname === openapiURL.pathname;
  }

  const name = fileName(uri);
  return name !== '' && name === fileName(locations.openapi);
}

function documentKey(uri: string, base: string | undefined, openapi: string | undefined): string | null {
  if (TargetsOpenAPI(uri, { openapi, asyncapi: base })) return openapi!;
  const url = parseURL(uri, base && parseURL(base) ? base : undefined);
  return url && /^https?:$/.test(url.protocol) ? withoutFragment(url) : null;
}

export function HasExternalRefs(value: unknown): boolean {
  return externalURIs(value).size > 0;
}

function externalURIs(value: unknown, uris = new Set<string>()): Set<string> {
  if (typeof value !== 'object' || value === null) return uris;
  if (isRefObject(value) && IsExternalRef(value.$ref)) uris.add(SplitRef(value.$ref).uri);
  Object.values(value).forEach((child) => externalURIs(child, uris));
  return uris;
}

export type FetchDocument = (url: URL) => Promise<unknown>;

// FetchExternalDocuments fetches, once each, the documents referenced by the AsyncAPI document and by the fetched
// documents. The OpenAPI document and the URLs `isAllowed` rejects are not fetched.
export async function FetchExternalDocuments(
  asyncapi: AsyncAPIObject,
  locations: DocumentLocations,
  fetchDocument: FetchDocument,
  isAllowed: (url: URL) => boolean,
): Promise<{ documents: ExternalDocuments; errors: string[] }> {
  const documents: ExternalDocuments = new Map();
  const errors: string[] = [];
  const seen = new Set<string>();

  const targets = (content: unknown, base: string | undefined) => [...externalURIs(content)].flatMap((uri) => {
    const key = documentKey(uri, base, locations.openapi);
    if (key === null || key === locations.openapi || seen.has(key)) return [];
    seen.add(key);
    if (isAllowed(new URL(key))) return [key];
    errors.push(`${key}: host not allowed`);
    return [];
  });

  for (let keys = targets(asyncapi, locations.asyncapi); keys.length > 0;) {
    const fetched = await Promise.all(keys.map(async (key) => {
      try {
        const content = await fetchDocument(new URL(key));
        documents.set(key, content);
        return [key, content] as const;
      } catch (error) {
        errors.push(`${key}: ${error instanceof Error ? error.message : error}`);
        return null;
      }
    }));
    keys = fetched.flatMap((entry) => (entry ? targets(entry[1], entry[0]) : []));
  }
  return { documents, errors };
}

export function ExternalRefAllowList(specUrls: string[], allowedHosts: string[] = [], base?: string): (url: URL) => boolean {
  const origins = new Set(specUrls.flatMap((url) => parseURL(url, base)?.origin ?? []));
  const hosts = new Set(allowedHosts.map((host) => host.trim().toLowerCase()).filter(Boolean));
  return (url) => /^https?:$/.test(url.protocol) && (origins.has(url.origin) || hosts.has(url.host) || hosts.has(url.origin));
}

export function ExternalDocumentFetcher(
  auth: AuthInformations,
  isAllowed: (url: URL) => boolean,
  isSpecOrigin: (url: URL) => boolean,
): FetchDocument {
  return async (target) => {
    if (!isAllowed(target)) throw new Error('host not allowed');
    const credentials = isSpecOrigin(target) ? auth : {};
    const url = new URL(target);
    Object.entries(credentials.query ?? {}).forEach(([key, value]) => url.searchParams.set(key, value));
    const response = await fetch(url.toString(), { headers: credentials.headers ?? {}, method: 'GET' });
    if (!response.ok) throw new Error(`unexpected status ${response.status}`);
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('text/html')) throw new Error('not a JSON or YAML document');
    const content = ParseSpecContent(await response.text(), contentType || target.pathname);
    if (typeof content !== 'object' || content === null || Array.isArray(content)) throw new Error('not a JSON or YAML document');
    return content;
  };
}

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

function isSpecDocument(document: unknown): boolean {
  return typeof document === 'object' && document !== null && ('openapi' in document || 'asyncapi' in document);
}

function child(value: unknown, ...path: string[]): unknown {
  return path.reduce<unknown>((current, token) => (
    typeof current === 'object' && current !== null && hasOwn(current, token) ? (current as Record<string, unknown>)[token] : undefined
  ), value);
}

// Part of a document imported as a schema: `components.schemas.<name>`, `$defs.<name>`, `definitions.<name>`,
// or the whole document for JSON schema files
function schemaTarget(document: unknown, key: string, tokens: string[]): { length: number; name: string } | null {
  const [first, second, third] = tokens;
  if (first === 'components' && second === 'schemas' && third !== undefined && child(document, first, second, third) !== undefined) {
    return { length: 3, name: third };
  }
  if ((first === '$defs' || first === 'definitions') && second !== undefined && child(document, first, second) !== undefined) {
    return { length: 2, name: second };
  }
  if (isSpecDocument(document) || (tokens.length > 0 && child(document, ...tokens) === undefined)) return null;
  return { length: 0, name: fileName(key).replace(/(\.schema)?\.(json|ya?ml)$/i, '') || 'schema' };
}

// ResolveExternalRefs returns a copy of the AsyncAPI document whose external references are resolved against the
// OpenAPI document and the fetched documents (see FetchExternalDocuments). Referenced schemas are imported into
// `components.schemas` with their original content, so MergeSchemas lists the OpenAPI ones once; other references
// are inlined. Unresolved references are kept, and rendered as broken references.
export function ResolveExternalRefs(
  asyncapi: AsyncAPIObject | null,
  openapi: OpenAPIObject | null,
  locations: DocumentLocations,
  fetched: ExternalDocuments = new Map(),
): AsyncAPIObject | null {
  const documents = new Map(fetched);
  if (openapi && locations.openapi) documents.set(locations.openapi, openapi);
  if (!asyncapi || documents.size === 0 || externalURIs(asyncapi).size === 0) return asyncapi;

  const asyncapiSchemas = (asyncapi.components?.schemas ?? {}) as Record<string, unknown>;
  const imported: Record<string, unknown> = {};
  const names = new Map<string, string>();

  const importSchema = (key: string, prefix: string[], name: string): string => {
    const id = `${key}#${prefix.map(EncodePointerToken).join('/')}`;
    let local = names.get(id);
    if (local !== undefined) return local;

    const content = child(documents.get(key), ...prefix);
    if (hasOwn(asyncapiSchemas, name) && StableStringify(asyncapiSchemas[name]) === StableStringify(content)) {
      names.set(id, name);
      return name;
    }
    const label = key === locations.openapi ? 'OpenAPI' : fileName(key);
    local = name;
    for (let i = 1; hasOwn(asyncapiSchemas, local) || hasOwn(imported, local); i++) {
      local = i === 1 ? `${name} (${label})` : `${name} (${label} ${i})`;
    }
    names.set(id, local);
    imported[local] = null;
    imported[local] = rewriteRefs(content, (ref) => resolveRef(ref, key, []));
    return local;
  };

  // `stack` holds the inlined targets, to stop circular chains. References of the AsyncAPI document itself
  // (`stack` null) are kept as written when unresolved, the others are prefixed with their document URL.
  const resolveRef = (ref: RefObject, base: string | undefined, stack: string[] | null): unknown => {
    const { uri, fragment } = SplitRef(ref.$ref);
    const key = uri === '' ? base : documentKey(uri, base, locations.openapi);
    const unresolved = stack === null ? ref : { ...ref, $ref: `${key ?? uri}${fragment}` };
    if (key === undefined || key === null || !documents.has(key)) return unresolved;

    const document = documents.get(key);
    const tokens = fragment === '' || fragment === '#' ? [] : PointerTokens(fragment);
    if (tokens.length === 0 && fragment.length > 1) return unresolved;

    const schema = schemaTarget(document, key, tokens);
    if (schema) return { ...ref, $ref: schemaPointer(importSchema(key, tokens.slice(0, schema.length), schema.name), tokens.slice(schema.length)) };

    const id = `${key}${fragment}`;
    if (stack?.includes(id)) return unresolved;
    try {
      const target = ResolvePointer(fragment, document as object);
      return rewriteRefs(target, (nested) => resolveRef(nested, key, [...stack ?? [], id]));
    } catch (error) {
      if (IsBrokenRefError(error)) return unresolved;
      throw error;
    }
  };

  const resolved = rewriteRefs(asyncapi, (ref) => (IsExternalRef(ref.$ref) ? resolveRef(ref, locations.asyncapi, null) : ref)) as AsyncAPIObject;
  if (Object.keys(imported).length === 0) return resolved;
  return {
    ...resolved,
    components: { ...resolved.components, schemas: { ...resolved.components?.schemas, ...imported } },
  } as AsyncAPIObject;
}
