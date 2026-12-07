import { OperationURLParams } from "@/components/Operation/Operation";
import { SchemaURLParams } from "@/components/Schema/Schema";
import { AsyncChannelEntry, AsyncMessageEntry, FindChannel, FindMessage } from "@/lib/asyncapi";
import { SpecContext } from "@/lib/context";
import { FindOperation, Operation, OperationKind } from "@/lib/operations";
import { FindSchema, SchemaEntry, SchemaSource } from "@/lib/schemas";
import { useContext, useMemo } from "react";
import { useParams } from "react-router-dom";

export function useOperationFromRouter(kind: OperationKind = "path"): Operation | null {
  const params = useParams() as OperationURLParams;
  const { spec } = useContext(SpecContext);

  return useMemo(
    () => FindOperation(spec, kind, params?.method, params?.path && decodeURIComponent(params.path)),
    [kind, params?.method, params?.path, spec]
  );
}

// useSchemaFromRouter returns the schema entry (OpenAPI and AsyncAPI schemas merged) matching the route
export function useSchemaFromRouter(source: SchemaSource): SchemaEntry | null {
  const params = useParams() as SchemaURLParams;
  const { schemas } = useContext(SpecContext);

  return useMemo(() => {
    if (!params?.name) return null;
    return FindSchema(schemas, source, decodeURIComponent(params.name));
  }, [params?.name, schemas, source])
}

export type ChannelURLParams = {
  channelId: string;
  messageKey?: string;
}

export function useChannelFromRouter(): AsyncChannelEntry | null {
  const params = useParams() as ChannelURLParams;
  const { asyncSpec } = useContext(SpecContext);

  return useMemo(() => FindChannel(asyncSpec, params?.channelId), [asyncSpec, params?.channelId]);
}

export function useMessageFromRouter(): AsyncMessageEntry | null {
  const params = useParams() as ChannelURLParams;
  const { asyncSpec } = useContext(SpecContext);

  return useMemo(
    () => FindMessage(asyncSpec, params?.channelId, params?.messageKey),
    [asyncSpec, params?.channelId, params?.messageKey]
  );
}
