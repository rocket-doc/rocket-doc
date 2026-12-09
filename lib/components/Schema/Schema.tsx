import { DirectionBadges } from "@/components/AsyncAPI/Direction";
import { BrokenRefText } from "@/components/BrokenRefText";
import { Error } from "@/components/Error/Error";
import { MethodBadge } from "@/components/MethodBadge";
import { MessageRoute } from "@/lib/asyncapi";
import { SpecContext } from "@/lib/context";
import { useSchemaFromRouter } from "@/lib/hooks/router";
import { OperationRoute } from "@/lib/operations";
import { ResolveRef } from "@/lib/ref";
import { SchemaSource, SchemaUsages } from "@/lib/schemas";
import { SpecDocument } from "@/lib/spec_parsing";
import { ParseType } from "@/lib/types";
import { Divider, Tag } from "antd";
import { ReferenceObject, SchemaObject } from "openapi3-ts/oas31";
import { useContext, useMemo } from "react";
import { Link } from "react-router-dom";
import { MarkdownWithUrl } from "../MarkdownWithUrl";
import { ColoredType } from "./ColoredType";
import { Field } from "./Field/Field";
import { ObjectRows } from "./Object";

type SchemaProps = {
  schema?: SchemaObject | ReferenceObject;
  spec: SpecDocument;
}


export function Schema({ schema, spec }: SchemaProps) {
  if (!schema || !spec) return null;

  const parsedType = ParseType(schema, spec);

  if (!parsedType.underlyingObject && !parsedType.underlyingObjects) return <ColoredType type={parsedType.fullTypeString} rootType={parsedType.rootType} />;
  return (
    <>
      <table className="w-full">
        <tbody>
          <ObjectRows depth={0} type={parsedType} spec={spec} />
        </tbody>
      </table>
    </>)
}

export type SchemaURLParams = {
  name: string;
}

// Schema page, `source` tells which document routes it: `/schemas/:name` or `/asyncapi/schemas/:name`
export function SchemaPage({ source }: { source: SchemaSource }) {
  const entry = useSchemaFromRouter(source);
  const { spec, asyncSpec } = useContext(SpecContext);
  const usages = useMemo(() => entry && SchemaUsages(entry, spec, asyncSpec), [entry, spec, asyncSpec]);

  if (!entry || !usages) return <Error title="Schema not found in current spec" />;

  const { name, document } = entry;
  const resolved = ResolveRef<SchemaObject>(entry.schema, document);
  const schema: SchemaObject = resolved.value ?? {};
  const parsedType = ParseType(schema, document, []);

  return (
    <div className="mt-1">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl m-0">Schema of: {name} </h1>
        {!!spec && !!asyncSpec && entry.sources.map((source) => <Tag key={source} className="m-0">{sourceLabels[source]}</Tag>)}
      </div>
      {entry.sources.length > 1 && <small className="opacity-70">
        Shared by both documents, with the same content.
      </small>}
      {schema.description && <MarkdownWithUrl>{schema.description}</MarkdownWithUrl>}
      <UsedBy usages={usages} />
      <Divider />
      {resolved.error && <BrokenRefText error={resolved.error} />}
      {
        parsedType.underlyingObjects ? <h3 className="my-1 text-xl">{parsedType.isAllOf ? "All of" : "One of"}</h3> : null
      }
      {!resolved.error && <table className="w-full">
        <tbody>
          <Field spec={document} type={parsedType} depth={0} hideBase name={name} />
        </tbody>
      </table>}
    </div>)
}

const sourceLabels: Record<SchemaSource, string> = {
  openapi: "OpenAPI",
  asyncapi: "AsyncAPI",
};

// Lists the operations & messages using the schema, directly or through other schemas
function UsedBy({ usages }: { usages: SchemaUsages }) {
  if (usages.operations.length === 0 && usages.messages.length === 0) return null;

  return (
    <details className="mt-2">
      <summary className="cursor-pointer">
        Used by {usages.operations.length > 0 && `${usages.operations.length} operation${usages.operations.length > 1 ? "s" : ""}`}
        {usages.operations.length > 0 && usages.messages.length > 0 && " and "}
        {usages.messages.length > 0 && `${usages.messages.length} message${usages.messages.length > 1 ? "s" : ""}`}
      </summary>
      <ul className="flex flex-col gap-1 pl-2 mt-1">
        {usages.operations.map((operation) => <li key={operation.id}>
          <Link to={OperationRoute(operation)} className="flex items-center gap-2">
            <MethodBadge method={operation.method} />
            <span className="font-mono text-sm break-all rd-link">{operation.path}</span>
          </Link>
        </li>)}
        {usages.messages.map((message) => <li key={message.id}>
          <Link to={MessageRoute(message.channelId, message.key)} className="flex items-center gap-2">
            <DirectionBadges actions={message.actions} short />
            <span className="font-mono text-sm rd-link">{message.name}</span>
            <small className="opacity-70">{message.channelId}</small>
          </Link>
        </li>)}
      </ul>
    </details>
  );
}
