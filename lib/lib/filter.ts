// Text filters shared by the sidebar filter and the search modal, for OpenAPI and AsyncAPI entries alike

// SanitizeFilter normalizes a user filter: case insensitive and trimmed
export function SanitizeFilter(filter: string): string {
  return filter.toLowerCase().trim();
}

// IncludesInsensitive tells whether a value contains an already sanitized filter
export function IncludesInsensitive(value: string | null | undefined, sanitizedFilter: string): boolean {
  return value?.toLowerCase().includes(sanitizedFilter) ?? false;
}
