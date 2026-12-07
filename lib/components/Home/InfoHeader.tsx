import { ExternalDocsLink } from "@/components/ExternalDocsLink";
import { MarkdownWithUrl } from "@/components/MarkdownWithUrl";
import { Divider, Tag } from "antd";
import { ReferenceObject } from "openapi3-ts/oas31";
import { ReactNode } from "react";

// Fields shared by the OpenAPI and AsyncAPI `info` objects
export type InfoFields = {
  title?: string;
  version?: string;
  // OpenAPI 3.1 only
  summary?: string;
  description?: string;
  termsOfService?: string;
  contact?: { name?: string; url?: string; email?: string };
  license?: { name: string; url?: string };
};

type InfoHeaderProps = {
  info?: InfoFields;
  // Specification name and version, eg. `OpenAPI 3.1.0`
  specLabel: string;
  // OpenAPI declares them on the document, AsyncAPI in `info`
  externalDocs?: { url: string; description?: string } | ReferenceObject;
  // Document external docs references are resolved against
  spec: object;
  // The first document of the page has the page title, the next ones a section title
  main?: boolean;
  fallbackTitle: string;
  // Rendered between the links and the description: statistics, servers...
  children?: ReactNode;
};

// Home page header of a document: title, version, links and description
export function InfoHeader({ info, specLabel, externalDocs, spec, main, fallbackTitle, children }: InfoHeaderProps) {
  const Title = main ? "h1" : "h2";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <Title className={`${main ? "text-3xl" : "text-2xl"} font-bold m-0`}>{info?.title ?? fallbackTitle}</Title>
        {info?.version && <Tag color="blue">v{info.version}</Tag>}
        <Tag>{specLabel}</Tag>
      </div>
      <div className="flex flex-wrap gap-4 text-sm empty:hidden">
        {info?.license?.name && (
          <span>
            License:{" "}
            {info.license.url
              ? <a href={info.license.url} target="_blank" rel="noreferrer">{info.license.name}</a>
              : info.license.name}
          </span>
        )}
        {info?.contact?.email && <span>Contact: <a href={`mailto:${info.contact.email}`}>{info.contact.name ?? info.contact.email}</a></span>}
        {info?.contact?.url && <a href={info.contact.url} target="_blank" rel="noreferrer">{info.contact.name ?? info.contact.url}</a>}
        {info?.termsOfService && <a href={info.termsOfService} target="_blank" rel="noreferrer">Terms of service</a>}
        <ExternalDocsLink docs={externalDocs} spec={spec} />
      </div>

      {children}

      {info?.summary && <p className="text-base opacity-80">{info.summary}</p>}
      {info?.description && <>
        <Divider className="my-1" />
        <MarkdownWithUrl>{info.description}</MarkdownWithUrl>
      </>}
    </div>
  );
}
