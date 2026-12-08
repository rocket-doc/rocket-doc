import { OpenAPIObject } from 'openapi3-ts/oas31';
import { parse as parseYaml } from 'yaml';
import { AsyncAPIObject } from './asyncapi_types';
import { IsYamlMediaType } from './media_type';

// A document Rocket Doc can render: OpenAPI (REST) or AsyncAPI (message driven APIs).
// Both are JSON documents in which local `$ref` are resolved, the AsyncAPI external ones targeting the OpenAPI document
// are resolved against it (see ResolveExternalRefs).
export type SpecDocument = OpenAPIObject | AsyncAPIObject;

export type ParsedSpec = (
  | { kind: 'openapi'; spec: OpenAPIObject }
  | { kind: 'asyncapi'; spec: AsyncAPIObject }
) & {
  // Where the document comes from: the absolute URL it was fetched from, or the name of the imported file
  location?: string;
};

// ParseSpecContent parses a raw specification document.
// YAML is used when the content type (or the file name) says so, JSON otherwise.
// YAML being a superset of JSON, YAML parsing is also used as a fallback for invalid JSON.
export function ParseSpecContent(content: string, hint?: string | null): OpenAPIObject {
  return parseRaw(content, hint) as OpenAPIObject;
}

function parseRaw(content: string, hint?: string | null): unknown {
  if (IsYamlMediaType(hint) || /\.(ya?ml)$/i.test(hint ?? '')) {
    return parseYaml(content);
  }

  try {
    return JSON.parse(content);
  } catch {
    return parseYaml(content);
  }
}

// IsAsyncAPIDocument tells whether a parsed document is an AsyncAPI one, from its `asyncapi` version field
export function IsAsyncAPIDocument(document: unknown): document is AsyncAPIObject {
  return typeof document === 'object' && document !== null && 'asyncapi' in document
    && typeof (document as AsyncAPIObject).asyncapi === 'string';
}

// DetectSpec classifies a parsed document using its version field: `asyncapi` or `openapi`.
// Only AsyncAPI 3.x is supported, older versions have a different structure (publish/subscribe).
// Documents without an `asyncapi` field are considered OpenAPI ones, as they always have been.
export function DetectSpec(document: unknown): ParsedSpec {
  if (typeof document !== 'object' || document === null || Array.isArray(document)) {
    throw new Error('The specification is not an object');
  }

  if (IsAsyncAPIDocument(document)) {
    if (!/^3\./.test(document.asyncapi)) {
      throw new Error(`Unsupported AsyncAPI version ${document.asyncapi}, only 3.x is supported`);
    }
    return { kind: 'asyncapi', spec: document };
  }
  return { kind: 'openapi', spec: document as OpenAPIObject };
}

// ParseSpecDocument parses a raw OpenAPI or AsyncAPI document and tells which one it is
export function ParseSpecDocument(content: string, hint?: string | null): ParsedSpec {
  return DetectSpec(parseRaw(content, hint));
}

// DocumentTitle is the title of the loaded documentation. When both documents are loaded the OpenAPI one is the
// main document, the AsyncAPI title is then shown by its home page and sidebar sections.
export function DocumentTitle(openapi: OpenAPIObject | null, asyncapi: AsyncAPIObject | null): string | undefined {
  return openapi?.info?.title ?? asyncapi?.info?.title;
}
