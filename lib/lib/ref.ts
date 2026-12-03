import { isReferenceObject, ReferenceObject } from "openapi3-ts/oas31";

// Maximum number of chained references followed before considering the spec broken
const maxRefDepth = 100;

// Decodes a single JSON pointer token as described in RFC 6901
function decodePointerToken(token: string): string {
  return decodeURIComponent(token).replace(/~1/g, "/").replace(/~0/g, "~");
}

// Encodes a single JSON pointer token as described in RFC 6901
export function EncodePointerToken(token: string): string {
  return token.replace(/~/g, "~0").replace(/\//g, "~1");
}

// ResolvePointer returns the value targeted by a local JSON pointer (`#/a/b`) in the given document
export function ResolvePointer(pointer: string, root: object): unknown {
  if (!pointer.startsWith("#/")) throw new Error(`External references are not supported: ${pointer}`);

  return pointer
    .slice("#/".length)
    .split("/")
    .map(decodePointerToken)
    .reduce<unknown>((current, token) => {
      if (current === null || typeof current !== "object") {
        throw new Error(`Reference not found: ${pointer}`);
      }
      const next = (current as Record<string, unknown>)[token];
      if (next === undefined) throw new Error(`Reference not found: ${pointer}`);
      return next;
    }, root);
}

// PointerTokens splits a local JSON pointer (`#/a/b`) into its decoded tokens
export function PointerTokens(pointer: string): string[] {
  if (!pointer.startsWith("#/")) return [];
  return pointer.slice("#/".length).split("/").map(decodePointerToken);
}

export function IsRef(value: unknown): value is ReferenceObject {
  return typeof value === "object" && value !== null && isReferenceObject(value);
}

// GetRef resolves a (possibly chained) reference object against a root document,
// which may be any JSON document (OpenAPI, AsyncAPI, ...).
// It returns the resolved object and the last reference path followed, or null when
// the given value was not a reference.
export function GetRef<T>(ref: T | ReferenceObject, root: object): [T, string | null] {
  let current: T | ReferenceObject = ref;
  let usedRef: string | null = null;

  for (let depth = 0; IsRef(current); depth++) {
    if (depth >= maxRefDepth) throw new Error(`Circular reference chain detected: ${current.$ref}`);
    usedRef = current.$ref;
    current = ResolvePointer(current.$ref, root) as T | ReferenceObject;
  }

  return [current as T, usedRef];
}
