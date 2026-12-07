import { BrokenRefText } from "@/components/BrokenRefText";
import { ResolveRef } from "@/lib/ref";
import { IconExternalLink } from "@tabler/icons-react";
import { ReferenceObject } from "openapi3-ts/oas31";

type ExternalDocs = { url: string; description?: string };

type ExternalDocsLinkProps = {
  // OpenAPI external docs, or AsyncAPI ones which may be references
  docs?: ExternalDocs | ReferenceObject;
  // Document references are resolved against
  spec: object;
  className?: string;
};

export function ExternalDocsLink({ docs, spec, className }: ExternalDocsLinkProps) {
  if (!docs) return null;
  const { value, error } = ResolveRef<ExternalDocs>(docs, spec);
  if (error) return <BrokenRefText error={error} />;
  if (!value.url) return null;
  return (
    <a href={value.url} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1 ${className ?? ""}`}>
      {value.description ?? "External documentation"}<IconExternalLink size={14} />
    </a>
  );
}
