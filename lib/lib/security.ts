import { TryGetRef } from '@/lib/ref';
import { OpenAPIObject, SecuritySchemeObject } from 'openapi3-ts/oas31';

// Security schemes may be declared as references, they are resolved once for the whole spec
export function ResolveSecuritySchemes(
  spec: OpenAPIObject | null
): Record<string, SecuritySchemeObject> {
  if (!spec) return {};

  return Object.fromEntries(
    Object.entries(spec.components?.securitySchemes ?? {}).flatMap(([name, scheme]) => {
      const resolved = TryGetRef<SecuritySchemeObject>(scheme, spec);
      return resolved ? [[name, resolved]] : []; // Indexes skip broken references
    })
  );
}
