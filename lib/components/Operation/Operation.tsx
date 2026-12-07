import DeprecatedTooltip from "@/components/DeprecatedTooltip";
import { BrokenRefAlert, Error, SectionBoundary } from "@/components/Error/Error";
import { ExternalDocsLink } from "@/components/ExternalDocsLink";
import { MethodBadge } from "@/components/MethodBadge";
import { PageHeader } from "@/components/PageHeader";
import { Parameters } from "@/components/Parameters/Parameters";
import { ResponseHeaders } from "@/components/Operation/ResponseHeaders";
import { Schema } from "@/components/Schema/Schema";
import { TryIt } from "@/components/TryIt/TryIt";
import { SpecContext } from "@/lib/context";
import { useOperationFromRouter } from "@/lib/hooks/router";
import { HttpMethod, Operation as OperationType, OperationKind } from "@/lib/operations";
import { GetRef, ResolveRef } from "@/lib/ref";
import { Alert, Tabs, Tag, Tooltip, Typography } from 'antd';
import { MediaTypeObject, OpenAPIObject, ResponseObject } from "openapi3-ts/oas31";
import { useContext, useMemo } from "react";
import { MarkdownWithUrl } from "../MarkdownWithUrl";

export type OperationURLParams = {
  method: HttpMethod;
  path: string;
}

type OperationProps = {
  kind?: OperationKind;
}

export function Operation({ kind = "path" }: OperationProps) {
  const { spec } = useContext(SpecContext);
  const operation = useOperationFromRouter(kind);

  if (!spec) return <Error title="Spec not loaded yet" />;
  if (!operation) return <Error title={`${kind === "webhook" ? "Webhook" : "Operation"} not found in current spec`} />;

  return (
    <div className="m-2 max-w-5xl">
      <PageHeader
        badge={<MethodBadge method={operation.method} className="!text-sm" />}
        title={operation.path}
        monoTitle
        flags={<>
          {operation.kind === "webhook" && <Tag color="geekblue">Webhook</Tag>}
          {operation.deprecated && <Tag color="red" className="flex items-center gap-1">Deprecated<DeprecatedTooltip /></Tag>}
        </>}
        summary={operation.summary}
        meta={<>
          {operation.operationId && <Typography.Text code copyable className="text-xs">{operation.operationId}</Typography.Text>}
          {operation.tags?.map((tag) => <Tag key={tag} className="m-0">{tag}</Tag>)}
          <ExternalDocsLink docs={operation.externalDocs} spec={spec} className="text-xs" />
        </>}
      />
      <Tabs
        items={[
          {
            label: <span>Description</span>,
            key: "description",
            children: <OperationSchema operation={operation} spec={spec} />,
          },
          {
            label: <span>Try it!</span>,
            key: "tryit", children: <SectionBoundary resetKey={operation.id}><TryIt
              operation={operation}
              spec={spec}
            /></SectionBoundary>
          },
        ]} />
    </div>
  )
}

type OperationSchemaProps = {
  operation: OperationType;
  spec: OpenAPIObject;
}

function OperationSchema({ operation, spec }: OperationSchemaProps) {
  return (<>
    {operation.kind === "webhook" && <Alert
      className="my-2"
      type="info"
      showIcon
      message="This operation is a webhook: the request is sent by the API to a consumer provided URL."
    />}
    {
      operation.description && <>
        <h2 className="text-2xl">Description</h2>
        <MarkdownWithUrl className="m-2 mr-0">{operation.description}</MarkdownWithUrl>
      </>
    }
    {
      operation.parameters?.length ? <>
        <h2 className="text-2xl">Parameters</h2>
        <SectionBoundary resetKey={operation.id}><Parameters parameters={operation.parameters} /></SectionBoundary>
      </> : null
    }
    {operation.requestBody && <SectionBoundary resetKey={operation.id}><RequestBody operation={operation} spec={spec} /></SectionBoundary>}
    {Object.keys(operation.responses ?? {}).length > 0 && <>
      <h2 className="text-2xl">Responses</h2>
      <SectionBoundary resetKey={operation.id}><Responses operation={operation} spec={spec} /></SectionBoundary>
    </>}
  </>)
}

function RequestBody({ operation, spec }: OperationSchemaProps) {
  const bodyObj = useMemo(() => GetRef(operation.requestBody, spec)[0], [operation, spec]);
  if (!bodyObj) return null;
  return (<>
    <h2 className="text-2xl">
      Request Body
      {bodyObj.required && <Tooltip title="Required"><span className="text-red-500 ml-1">*</span></Tooltip>}
    </h2>
    {bodyObj.description && <MarkdownWithUrl className="m-2 mr-0">{bodyObj.description}</MarkdownWithUrl>}
    <Tabs items={
      Object.entries(bodyObj.content ?? {}).map(([mediaType, mediaObj]) => {
        return { key: mediaType, label: mediaType, children: <Schema schema={mediaObj.schema} spec={spec} /> }
      })
    } />
  </>)
}

function Responses({ operation, spec }: OperationSchemaProps) {
  const responses = useMemo(
    () => Object.entries(operation.responses ?? {}).map(
      ([status, response]) => [status, ResolveRef<ResponseObject>(response, spec)] as const
    ),
    [operation, spec]
  );

  return (<>
    <small className="text-s">Status</small>
    <Tabs
      tabBarStyle={{ marginBottom: 0 }}
      items={responses.map(([status, { value: response, error }]) => ({
        key: status,
        label: status,
        children: error ? <BrokenRefAlert error={error} /> : (<>
          {response.description && <MarkdownWithUrl>{response.description}</MarkdownWithUrl>}
          <ResponseHeaders headers={response.headers} spec={spec} />
          {response.content && <Tabs
            items={
              Object.entries(response.content).map(([mediaType, mediaObj]) => {
                return { key: mediaType, label: mediaType, children: <Schema schema={(mediaObj as MediaTypeObject).schema} spec={spec} /> }
              })
            }
          />}
        </>)
      }))} />
  </>)
}
