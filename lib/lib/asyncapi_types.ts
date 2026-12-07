import { ReferenceObject, SchemaObject } from 'openapi3-ts/oas31';

// Minimal AsyncAPI 3.x typings, limited to the fields rendered by Rocket Doc.
// See https://www.asyncapi.com/docs/reference/specification/v3.0.0
// Bindings and traits are kept opaque: they are not rendered.

export type AsyncAPIReference = ReferenceObject;
export type MaybeRef<T> = T | AsyncAPIReference;

export type AsyncAPIContactObject = { name?: string; url?: string; email?: string };
export type AsyncAPILicenseObject = { name: string; url?: string };
export type AsyncAPIExternalDocumentationObject = { description?: string; url: string };
export type AsyncAPITagObject = {
  name: string;
  description?: string;
  externalDocs?: MaybeRef<AsyncAPIExternalDocumentationObject>;
};

export type AsyncAPIInfoObject = {
  title: string;
  version: string;
  description?: string;
  termsOfService?: string;
  contact?: AsyncAPIContactObject;
  license?: AsyncAPILicenseObject;
  tags?: MaybeRef<AsyncAPITagObject>[];
  externalDocs?: MaybeRef<AsyncAPIExternalDocumentationObject>;
};

export type AsyncAPIServerVariableObject = {
  enum?: string[];
  default?: string;
  description?: string;
  examples?: string[];
};

export type AsyncAPISecuritySchemeType =
  | 'userPassword'
  | 'apiKey'
  | 'X509'
  | 'symmetricEncryption'
  | 'asymmetricEncryption'
  | 'httpApiKey'
  | 'http'
  | 'oauth2'
  | 'openIdConnect'
  | 'plain'
  | 'scramSha256'
  | 'scramSha512'
  | 'gssapi';

export type AsyncAPISecuritySchemeObject = {
  type: AsyncAPISecuritySchemeType;
  description?: string;
  // httpApiKey
  name?: string;
  // apiKey: user | password, httpApiKey: query | header | cookie
  in?: string;
  // http
  scheme?: string;
  bearerFormat?: string;
  // oauth2
  flows?: Record<string, unknown>;
  scopes?: string[];
  // openIdConnect
  openIdConnectUrl?: string;
};

export type AsyncAPIServerObject = {
  host: string;
  protocol: string;
  protocolVersion?: string;
  pathname?: string;
  description?: string;
  title?: string;
  summary?: string;
  variables?: Record<string, MaybeRef<AsyncAPIServerVariableObject>>;
  security?: MaybeRef<AsyncAPISecuritySchemeObject>[];
  tags?: MaybeRef<AsyncAPITagObject>[];
  externalDocs?: MaybeRef<AsyncAPIExternalDocumentationObject>;
  bindings?: unknown;
};

export type AsyncAPIParameterObject = {
  enum?: string[];
  default?: string;
  description?: string;
  examples?: string[];
  location?: string;
};

export type AsyncAPICorrelationIdObject = {
  description?: string;
  location: string;
};

// AsyncAPI 3 payloads are either a schema (AsyncAPI schema, a JSON Schema superset)
// or a multi format schema object wrapping a schema in another format (Avro, ...)
export type AsyncAPIMultiFormatSchemaObject = {
  schemaFormat: string;
  schema: unknown;
};

export type AsyncAPIMessageExampleObject = {
  headers?: Record<string, unknown>;
  payload?: unknown;
  name?: string;
  summary?: string;
};

export type AsyncAPIMessageObject = {
  headers?: MaybeRef<SchemaObject | AsyncAPIMultiFormatSchemaObject>;
  payload?: MaybeRef<SchemaObject | AsyncAPIMultiFormatSchemaObject>;
  correlationId?: MaybeRef<AsyncAPICorrelationIdObject>;
  contentType?: string;
  name?: string;
  title?: string;
  summary?: string;
  description?: string;
  deprecated?: boolean;
  tags?: MaybeRef<AsyncAPITagObject>[];
  externalDocs?: MaybeRef<AsyncAPIExternalDocumentationObject>;
  bindings?: unknown;
  examples?: AsyncAPIMessageExampleObject[];
  traits?: unknown[];
};

export type AsyncAPIChannelObject = {
  address?: string | null;
  messages?: Record<string, MaybeRef<AsyncAPIMessageObject>>;
  title?: string;
  summary?: string;
  description?: string;
  servers?: AsyncAPIReference[];
  parameters?: Record<string, MaybeRef<AsyncAPIParameterObject>>;
  tags?: MaybeRef<AsyncAPITagObject>[];
  externalDocs?: MaybeRef<AsyncAPIExternalDocumentationObject>;
  bindings?: unknown;
};

// `send`: the application described by the document sends the message,
// `receive`: the application expects to receive the message
export type AsyncAPIAction = 'send' | 'receive';

export type AsyncAPIOperationReplyObject = {
  address?: MaybeRef<{ location: string; description?: string }>;
  channel?: AsyncAPIReference;
  messages?: AsyncAPIReference[];
};

export type AsyncAPIOperationObject = {
  action: AsyncAPIAction;
  channel: AsyncAPIReference;
  title?: string;
  summary?: string;
  description?: string;
  security?: MaybeRef<AsyncAPISecuritySchemeObject>[];
  tags?: MaybeRef<AsyncAPITagObject>[];
  externalDocs?: MaybeRef<AsyncAPIExternalDocumentationObject>;
  bindings?: unknown;
  traits?: unknown[];
  messages?: AsyncAPIReference[];
  reply?: MaybeRef<AsyncAPIOperationReplyObject>;
};

export type AsyncAPIComponentsObject = {
  schemas?: Record<string, MaybeRef<SchemaObject | AsyncAPIMultiFormatSchemaObject>>;
  servers?: Record<string, MaybeRef<AsyncAPIServerObject>>;
  channels?: Record<string, MaybeRef<AsyncAPIChannelObject>>;
  operations?: Record<string, MaybeRef<AsyncAPIOperationObject>>;
  messages?: Record<string, MaybeRef<AsyncAPIMessageObject>>;
  securitySchemes?: Record<string, MaybeRef<AsyncAPISecuritySchemeObject>>;
  parameters?: Record<string, MaybeRef<AsyncAPIParameterObject>>;
  correlationIds?: Record<string, MaybeRef<AsyncAPICorrelationIdObject>>;
  [key: string]: unknown;
};

export type AsyncAPIObject = {
  asyncapi: string;
  id?: string;
  info: AsyncAPIInfoObject;
  servers?: Record<string, MaybeRef<AsyncAPIServerObject>>;
  defaultContentType?: string;
  channels?: Record<string, MaybeRef<AsyncAPIChannelObject>>;
  operations?: Record<string, MaybeRef<AsyncAPIOperationObject>>;
  components?: AsyncAPIComponentsObject;
};
