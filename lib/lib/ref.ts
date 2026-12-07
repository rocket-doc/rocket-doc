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

// BrokenRefError is thrown when a reference cannot be resolved: unknown target, external document
// or circular chain. Every renderer handles it the same way for OpenAPI and AsyncAPI documents,
// see the "Broken references" section of README.md.
export class BrokenRefError extends Error {
  readonly ref: string;

  constructor(ref: string, reason: string) {
    super(`${reason}: ${ref}`);
    this.name = "BrokenRefError";
    this.ref = ref;
  }
}

export function IsBrokenRefError(error: unknown): error is BrokenRefError {
  return error instanceof BrokenRefError;
}

// ResolvePointer returns the value targeted by a local JSON pointer (`#/a/b`) in the given document
export function ResolvePointer(pointer: string, root: object): unknown {
  if (!pointer.startsWith("#/")) throw new BrokenRefError(pointer, "External references are not supported");

  return pointer
    .slice("#/".length)
    .split("/")
    .map(decodePointerToken)
    .reduce<unknown>((current, token) => {
      if (current === null || typeof current !== "object") {
        throw new BrokenRefError(pointer, "Reference not found");
      }
      const next = (current as Record<string, unknown>)[token];
      if (next === undefined) throw new BrokenRefError(pointer, "Reference not found");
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
    if (depth >= maxRefDepth) throw new BrokenRefError(current.$ref, "Circular reference chain detected");
    usedRef = current.$ref;
    current = ResolvePointer(current.$ref, root) as T | ReferenceObject;
  }

  return [current as T, usedRef];
}

// TryGetRef resolves a reference like GetRef, it returns undefined when the reference is broken.
// It is meant for indexes (sidebar, search, counts...), which skip what cannot be resolved.
export function TryGetRef<T>(ref: T | ReferenceObject | undefined, root: object): T | undefined {
  if (ref === undefined) return undefined;
  try {
    return GetRef<T>(ref, root)[0];
  } catch (error) {
    if (IsBrokenRefError(error)) return undefined;
    throw error;
  }
}

export type ResolvedRef<T> = { value: T; error?: undefined } | { value?: undefined; error: BrokenRefError };

// ResolveRef resolves a reference for display: pages render the broken ones in place (see BrokenRefText),
// next to the items that could be resolved.
export function ResolveRef<T>(ref: T | ReferenceObject, root: object): ResolvedRef<T> {
  try {
    return { value: GetRef<T>(ref, root)[0] };
  } catch (error) {
    if (IsBrokenRefError(error)) return { error };
    throw error;
  }
}
