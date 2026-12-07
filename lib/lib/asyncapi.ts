import { ReferenceObject, SchemaObject } from 'openapi3-ts/oas31';
import {
  AsyncAPIAction,
  AsyncAPIChannelObject,
  AsyncAPIMessageObject,
  AsyncAPIMultiFormatSchemaObject,
  AsyncAPIObject,
  AsyncAPIOperationObject,
  AsyncAPISecuritySchemeObject,
  AsyncAPIServerObject,
  MaybeRef,
} from './asyncapi_types';
import { IncludesInsensitive, SanitizeFilter } from './filter';
import { BrokenRefError, PointerTokens, ResolveRef, TryGetRef } from './ref';

export type AsyncOperationEntry = {
  id: string;
  operation: AsyncAPIOperationObject;
};

export type AsyncMessageEntry = {
  // Unique identifier, `<channel id>/<message key>`
  id: string;
  channelId: string;
  // Key of the message in the channel `messages` map
  key: string;
  message: AsyncAPIMessageObject;
  // Display name: the message `name`, then its `title`, then its key
  name: string;
  // Actions of the operations exchanging this message on this channel, from the application point of view
  actions: AsyncAPIAction[];
  operations: AsyncOperationEntry[];
};

export type AsyncChannelEntry = {
  id: string;
  channel: AsyncAPIChannelObject;
  address: string | null;
  // Display name: the channel `title`, then its id
  title: string;
  messages: AsyncMessageEntry[];
  operations: AsyncOperationEntry[];
};

// Servers and security schemes listed on pages keep their broken references, rendered in place
export type AsyncServerEntry = { name: string } & (
  | { server: AsyncAPIServerObject; error?: undefined }
  | { server?: undefined; error: BrokenRefError }
);

export type AsyncSecurityEntry = {
  name: string;
  scheme: AsyncAPISecuritySchemeObject;
};

export type AsyncSecurityRequirement = { name: string } & (
  | { scheme: AsyncAPISecuritySchemeObject; error?: undefined }
  | { scheme?: undefined; error: BrokenRefError }
);

export function ChannelRoute(channelId: string): string {
  return `/channels/${encodeURIComponent(channelId)}`;
}

export function MessageRoute(channelId: string, key: string): string {
  return `${ChannelRoute(channelId)}/messages/${encodeURIComponent(key)}`;
}

const directionOrder: AsyncAPIAction[] = ['receive', 'send'];

function sortActions(actions: Iterable<AsyncAPIAction>): AsyncAPIAction[] {
  const unique = new Set(actions);
  return directionOrder.filter((action) => unique.has(action));
}

type ResolvedOperation = AsyncOperationEntry & {
  channel?: AsyncAPIChannelObject;
  // Resolved messages, undefined when the operation does not restrict them (every message of the channel)
  messages?: AsyncAPIMessageObject[];
};

function resolveOperations(spec: AsyncAPIObject): ResolvedOperation[] {
  return Object.entries(spec.operations ?? {}).flatMap(([id, operationOrRef]) => {
    const operation = TryGetRef(operationOrRef, spec);
    if (!operation) return [];
    return [{
      id,
      operation,
      channel: TryGetRef<AsyncAPIChannelObject>(operation.channel, spec),
      messages: operation.messages
        ?.map((message) => TryGetRef<AsyncAPIMessageObject>(message, spec))
        .filter((message): message is AsyncAPIMessageObject => message !== undefined),
    }];
  });
}

function channelMatches(channel: AsyncChannelEntry, filter: string): boolean {
  return IncludesInsensitive(channel.id, filter)
    || IncludesInsensitive(channel.address, filter)
    || IncludesInsensitive(channel.channel.title, filter)
    || IncludesInsensitive(channel.channel.summary, filter)
    || IncludesInsensitive(channel.channel.description, filter);
}

function messageMatches(message: AsyncMessageEntry, filter: string): boolean {
  return IncludesInsensitive(message.key, filter)
    || IncludesInsensitive(message.name, filter)
    || IncludesInsensitive(message.message.title, filter)
    || IncludesInsensitive(message.message.summary, filter)
    || IncludesInsensitive(message.message.description, filter)
    || message.operations.some(({ id }) => IncludesInsensitive(id, filter));
}

function buildChannels(spec: AsyncAPIObject): AsyncChannelEntry[] {
  const operations = resolveOperations(spec);

  return Object.entries(spec.channels ?? {}).flatMap(([id, channelOrRef]) => {
    const channel = TryGetRef(channelOrRef, spec);
    if (!channel) return [];

    const channelOperations = operations.filter((operation) => operation.channel === channel);
    const messages = Object.entries(channel.messages ?? {}).flatMap(([key, messageOrRef]) => {
      const message = TryGetRef(messageOrRef, spec);
      if (!message) return [];

      const messageOperations = channelOperations.filter(
        (operation) => !operation.messages || operation.messages.includes(message)
      );
      return [{
        id: `${id}/${key}`,
        channelId: id,
        key,
        message,
        name: message.name ?? message.title ?? key,
        actions: sortActions(messageOperations.map(({ operation }) => operation.action)),
        operations: messageOperations.map(({ id, operation }) => ({ id, operation })),
      }];
    });

    return [{
      id,
      channel,
      address: channel.address ?? null,
      title: channel.title ?? id,
      messages,
      operations: channelOperations.map(({ id, operation }) => ({ id, operation })),
    }];
  });
}

// Channels are only computed once per document, the navbar, the search modal and the routes share them
const channelsCache = new WeakMap<AsyncAPIObject, AsyncChannelEntry[]>();

// ExtractChannels returns the channels of an AsyncAPI document with their messages, and the direction
// of each message deduced from the operations referencing it.
// When a filter is given, channels matching it are returned whole, others only keep their matching messages.
export function ExtractChannels(spec: AsyncAPIObject | null, filter = ''): AsyncChannelEntry[] {
  if (!spec) return [];

  let channels = channelsCache.get(spec);
  if (!channels) {
    channels = buildChannels(spec);
    channelsCache.set(spec, channels);
  }

  const sanitized = SanitizeFilter(filter);
  if (sanitized === '') return channels;

  return channels.flatMap((channel) => {
    if (channelMatches(channel, sanitized)) return [channel];
    const messages = channel.messages.filter((message) => messageMatches(message, sanitized));
    return messages.length ? [{ ...channel, messages }] : [];
  });
}

export type AsyncSearchResults = {
  channels: AsyncChannelEntry[];
  messages: AsyncMessageEntry[];
};

// SearchAsyncAPI returns the channels and the messages matching the query, for the search modal
export function SearchAsyncAPI(spec: AsyncAPIObject | null, query: string): AsyncSearchResults {
  const sanitized = SanitizeFilter(query);
  if (!spec || sanitized === '') return { channels: [], messages: [] };

  const channels = ExtractChannels(spec);
  return {
    channels: channels.filter((channel) => channelMatches(channel, sanitized)),
    messages: channels.flatMap(({ messages }) => messages.filter((message) => messageMatches(message, sanitized))),
  };
}

export function FindChannel(spec: AsyncAPIObject | null, channelId: string | undefined): AsyncChannelEntry | null {
  if (!channelId) return null;
  return ExtractChannels(spec).find(({ id }) => id === channelId) ?? null;
}

export function FindMessage(
  spec: AsyncAPIObject | null,
  channelId: string | undefined,
  key: string | undefined
): AsyncMessageEntry | null {
  if (!key) return null;
  return FindChannel(spec, channelId)?.messages.find((message) => message.key === key) ?? null;
}

export function CountMessages(channels: AsyncChannelEntry[]): number {
  return channels.reduce((count, { messages }) => count + messages.length, 0);
}

// Name of a referenced component, eg. `gateway` for `#/servers/gateway`
function referenceName(value: unknown, fallback: string): string {
  if (typeof value === 'object' && value !== null && '$ref' in value && typeof value.$ref === 'string') {
    const tokens = PointerTokens(value.$ref);
    return tokens[tokens.length - 1] ?? fallback;
  }
  return fallback;
}

// ChannelServers returns the servers a channel is available on: the ones it lists, or every server
export function ChannelServers(spec: AsyncAPIObject, channel?: AsyncAPIChannelObject): AsyncServerEntry[] {
  const resolve = (name: string, serverOrRef: MaybeRef<AsyncAPIServerObject>): AsyncServerEntry => {
    const { value, error } = ResolveRef(serverOrRef, spec);
    return error ? { name, error } : { name, server: value! };
  };

  if (channel?.servers?.length) {
    return channel.servers.map((ref, i) => resolve(referenceName(ref, `server ${i + 1}`), ref));
  }
  return Object.entries(spec.servers ?? {}).map(([name, server]) => resolve(name, server));
}

// ServerUrl builds the URL a client connects to, optionally with a channel address
export function ServerUrl(server: AsyncAPIServerObject, address?: string | null): string {
  const pathname = (server.pathname ?? '').replace(/\/$/, '');
  const channelPath = address ? (address.startsWith('/') ? address : `/${address}`) : '';
  return `${server.protocol}://${server.host}${pathname}${channelPath}`;
}

// ResolveSecurity resolves a list of security schemes (servers & operations security)
export function ResolveSecurity(
  spec: AsyncAPIObject,
  security: MaybeRef<AsyncAPISecuritySchemeObject>[] | undefined
): AsyncSecurityRequirement[] {
  return (security ?? []).map((schemeOrRef, i) => {
    const name = referenceName(schemeOrRef, `scheme ${i + 1}`);
    const { value, error } = ResolveRef(schemeOrRef, spec);
    return error ? { name, error } : { name, scheme: value! };
  });
}

// ResolveAsyncSecuritySchemes returns every security scheme declared in the components
export function ResolveAsyncSecuritySchemes(spec: AsyncAPIObject | null): AsyncSecurityEntry[] {
  if (!spec) return [];
  return Object.entries(spec.components?.securitySchemes ?? {}).flatMap(([name, schemeOrRef]) => {
    const scheme = TryGetRef(schemeOrRef, spec);
    return scheme ? [{ name, scheme }] : [];
  });
}

const saslMechanisms: Partial<Record<AsyncAPISecuritySchemeObject['type'], string>> = {
  plain: 'SASL PLAIN',
  scramSha256: 'SASL SCRAM-SHA-256',
  scramSha512: 'SASL SCRAM-SHA-512',
  gssapi: 'SASL GSSAPI',
};

export function AsyncSecuritySchemeDescription(scheme: AsyncAPISecuritySchemeObject): string {
  switch (scheme.type) {
    case 'http':
      return `HTTP ${scheme.scheme ?? ''}${scheme.bearerFormat ? ` (${scheme.bearerFormat})` : ''}`.trim();
    case 'httpApiKey':
      return `API key in ${scheme.in ?? '?'} (${scheme.name ?? '?'})`;
    case 'apiKey':
      return `API key in ${scheme.in ?? '?'}`;
    case 'userPassword':
      return 'User & password';
    case 'X509':
      return 'X.509 certificate';
    case 'symmetricEncryption':
      return 'Symmetric encryption';
    case 'asymmetricEncryption':
      return 'Asymmetric encryption';
    case 'oauth2':
      return `OAuth 2.0 (${Object.keys(scheme.flows ?? {}).join(', ')})`;
    case 'openIdConnect':
      return `OpenID Connect (${scheme.openIdConnectUrl ?? ''})`;
    default:
      return saslMechanisms[scheme.type] ?? scheme.type ?? '';
  }
}

export type DirectionInfo = {
  // Short meaning, used by the sidebar legend
  legend: string;
  label: string;
  description: string;
};

// AsyncAPI 3 actions describe what the application (the API documented) does with a message:
// `receive` means clients send the message to the API, `send` means the API sends it to clients.
export const Directions: Record<AsyncAPIAction, DirectionInfo> = {
  receive: {
    legend: 'Sent by client',
    label: 'Client → API',
    description: 'Sent by clients, received by the API (AsyncAPI "receive" operation, from the API point of view)',
  },
  send: {
    legend: 'Sent by API',
    label: 'API → Client',
    description: 'Sent by the API, received by clients (AsyncAPI "send" operation, from the API point of view)',
  },
};

// AsyncSectionTitle names the AsyncAPI section after the protocol of its servers when they all share it
export function AsyncSectionTitle(spec: AsyncAPIObject): string {
  const protocols = new Set(
    ChannelServers(spec).flatMap(({ server }) => server ? [server.protocol?.toLowerCase().replace(/^wss$/, 'ws')] : [])
  );
  if (protocols.size === 1 && protocols.has('ws')) return 'WebSocket';
  return 'Channels';
}

// Schema formats rendered as JSON schemas, see https://www.asyncapi.com/docs/reference/specification/v3.0.0#multiFormatSchemaObject
const jsonSchemaFormats = [
  /^application\/vnd\.aai\.asyncapi(\+json|\+yaml)?(;|$)/,
  /^application\/schema(\+json|\+yaml)?(;|$)/,
  /^application\/vnd\.oai\.openapi(\+json|\+yaml)?(;|$)/,
];

function isMultiFormatSchema(value: unknown): value is AsyncAPIMultiFormatSchemaObject {
  return typeof value === 'object' && value !== null && 'schemaFormat' in value && 'schema' in value;
}

export type MessageSchema = {
  // Schema to render, either a schema or a reference to one
  schema?: SchemaObject | ReferenceObject;
  // Schema format when it is not a JSON schema, nothing is rendered then
  unsupportedFormat?: string;
};

// MessageSchema unwraps the payload or headers of a message, multi format schemas are supported
// when they hold a JSON schema compatible format
export function MessageSchema(
  value: MaybeRef<SchemaObject | AsyncAPIMultiFormatSchemaObject> | undefined,
  spec: AsyncAPIObject
): MessageSchema {
  if (value === undefined) return {};

  const resolved = TryGetRef(value, spec);
  if (!isMultiFormatSchema(resolved)) return { schema: value as SchemaObject | ReferenceObject };

  if (!jsonSchemaFormats.some((format) => format.test(resolved.schemaFormat))) {
    return { unsupportedFormat: resolved.schemaFormat };
  }
  return { schema: resolved.schema as SchemaObject | ReferenceObject };
}

// ReplyMessages returns the messages an operation expects as a reply (request/reply pattern).
// The reply channel defaults to the operation one, every message of that channel is expected
// when the reply does not list any.
export function ReplyMessages(spec: AsyncAPIObject, operation: AsyncAPIOperationObject): AsyncMessageEntry[] {
  const reply = TryGetRef(operation.reply, spec);
  if (!reply) return [];

  const channel = TryGetRef<AsyncAPIChannelObject>(reply.channel ?? operation.channel, spec);
  const entry = ExtractChannels(spec).find((candidate) => candidate.channel === channel);
  if (!entry) return [];
  if (!reply.messages?.length) return entry.messages;

  const messages = reply.messages.map((message) => TryGetRef<AsyncAPIMessageObject>(message, spec));
  return entry.messages.filter(({ message }) => messages.includes(message));
}
