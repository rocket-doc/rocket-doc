import { describe, expect, it } from 'vitest';
import {
  AsyncSectionTitle,
  AsyncSecuritySchemeDescription,
  ChannelRoute,
  ChannelServers,
  CountMessages,
  ExtractChannels,
  FindChannel,
  FindMessage,
  MessageRoute,
  MessageSchema,
  ReplyMessages,
  ResolveAsyncSecuritySchemes,
  ResolveSecurity,
  SearchAsyncAPI,
  ServerUrl,
} from './asyncapi';
import { AsyncAPIObject } from './asyncapi_types';
import { asyncSpec } from './testdata/asyncapi';

describe('ExtractChannels', () => {
  const channels = ExtractChannels(asyncSpec);

  it('lists channels with their messages', () => {
    expect(channels.map(({ id, address, title }) => ({ id, address, title }))).toEqual([
      { id: 'store', address: '/store', title: 'store' },
      { id: 'pets/v2', address: '/pets/events', title: 'Pets' },
    ]);
    expect(CountMessages(channels)).toBe(5);
    expect(channels[0].messages.map(({ key, name }) => [key, name])).toEqual([
      ['clientStart', 'start'],
      ['serverStart', 'start'],
      ['serverError', 'error'],
    ]);
    expect(channels[1].messages[1].name).toBe('ack');
  });

  it('deduces directions from the operations referencing channel messages', () => {
    const store = channels[0];
    expect(store.messages.map(({ actions }) => actions)).toEqual([['receive'], ['send'], ['send']]);
    expect(store.messages[0].operations.map(({ id }) => id)).toEqual(['receiveStart']);
    expect(store.operations.map(({ id }) => id)).toEqual(['receiveStart', 'sendStart', 'sendError']);
  });

  it('applies operations without messages to every message of their channel', () => {
    const pets = channels[1];
    expect(pets.messages.map(({ actions }) => actions)).toEqual([['receive'], ['receive', 'send']]);
  });

  it('does not mix up channels sharing a component message', () => {
    const petsStart = FindMessage(asyncSpec, 'pets/v2', 'clientStart');
    expect(petsStart?.operations.map(({ id }) => id)).toEqual(['petsReceive']);
  });

  it('filters channels and messages', () => {
    expect(ExtractChannels(asyncSpec, 'PETS').map(({ id, messages }) => [id, messages.length])).toEqual([['pets/v2', 2]]);
    expect(ExtractChannels(asyncSpec, 'error').map(({ id, messages }) => [id, messages.map(({ key }) => key)])).toEqual([
      ['store', ['serverError']],
    ]);
    expect(ExtractChannels(asyncSpec, 'petsEcho')[0].messages.map(({ key }) => key)).toEqual(['clientAck']);
    expect(ExtractChannels(asyncSpec, 'nothing')).toEqual([]);
    expect(ExtractChannels(null)).toEqual([]);
  });

  it('skips unresolvable references, as OpenAPI indexes do', () => {
    const broken = {
      asyncapi: '3.0.0',
      info: { title: 'broken', version: '1' },
      channels: { a: { messages: { m: { $ref: '#/components/messages/missing' }, ok: { name: 'ok' } } }, b: { $ref: '#/nope' } },
      operations: { op: { action: 'send', channel: { $ref: '#/channels/missing' } } },
    } as unknown as AsyncAPIObject;
    const channels = ExtractChannels(broken);
    expect(channels.map(({ id, messages }) => [id, messages.map(({ key, actions }) => [key, actions])])).toEqual([
      ['a', [['ok', []]]],
    ]);
  });
});

describe('SearchAsyncAPI', () => {
  it('returns matching channels and messages', () => {
    const results = SearchAsyncAPI(asyncSpec, 'start');
    expect(results.channels).toEqual([]);
    expect(results.messages.map(({ id }) => id)).toEqual(['store/clientStart', 'store/serverStart', 'pets/v2/clientStart']);
    expect(SearchAsyncAPI(asyncSpec, 'legacy').channels.map(({ id }) => id)).toEqual(['store']);
    expect(SearchAsyncAPI(asyncSpec, ' ')).toEqual({ channels: [], messages: [] });
  });
});

describe('routes', () => {
  it('encodes channel ids and message keys', () => {
    expect(ChannelRoute('pets/v2')).toBe('/channels/pets%2Fv2');
    expect(MessageRoute('pets/v2', 'client Ack')).toBe('/channels/pets%2Fv2/messages/client%20Ack');
    expect(FindChannel(asyncSpec, 'pets/v2')?.title).toBe('Pets');
    expect(FindChannel(asyncSpec, 'unknown')).toBeNull();
    expect(FindMessage(asyncSpec, 'store', 'unknown')).toBeNull();
  });
});

describe('servers & security', () => {
  it('returns the servers of a channel, or every server', () => {
    expect(ChannelServers(asyncSpec, FindChannel(asyncSpec, 'store')!.channel).map(({ name }) => name)).toEqual(['main']);
    expect(ChannelServers(asyncSpec, FindChannel(asyncSpec, 'pets/v2')!.channel).map(({ name }) => name)).toEqual(['main', 'ticket']);
  });

  it('builds server URLs', () => {
    const { ticket } = asyncSpec.servers as Record<string, never>;
    expect(ServerUrl(ticket, '/pets/events')).toBe('wss://api.example.com/v1/pets/events');
    expect(ServerUrl(ticket, 'pets')).toBe('wss://api.example.com/v1/pets');
    expect(ServerUrl(ticket)).toBe('wss://api.example.com/v1');
  });

  it('resolves security schemes', () => {
    const [{ server }] = ChannelServers(asyncSpec, FindChannel(asyncSpec, 'store')!.channel);
    expect(ResolveSecurity(asyncSpec, server!.security)).toEqual([
      { name: 'bearer', scheme: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    ]);
    expect(ResolveSecurity(asyncSpec, [{ type: 'X509' }])).toEqual([{ name: 'scheme 1', scheme: { type: 'X509' } }]);
    expect(ResolveAsyncSecuritySchemes(asyncSpec).map(({ name }) => name)).toEqual(['bearer', 'ticket']);
  });

  it('keeps broken servers and security schemes, pages render them in place', () => {
    const broken = {
      ...asyncSpec,
      channels: { a: { servers: [{ $ref: '#/servers/missing' }] } },
    } as unknown as AsyncAPIObject;
    const [entry] = ChannelServers(broken, broken.channels!.a as never);
    expect(entry.name).toBe('missing');
    expect(entry.error?.ref).toBe('#/servers/missing');
    const [requirement] = ResolveSecurity(asyncSpec, [{ $ref: '#/components/securitySchemes/missing' }]);
    expect(requirement.name).toBe('missing');
    expect(requirement.error?.message).toBe('Reference not found: #/components/securitySchemes/missing');
  });

  it('describes security schemes', () => {
    expect(AsyncSecuritySchemeDescription({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })).toBe('HTTP bearer (JWT)');
    expect(AsyncSecuritySchemeDescription({ type: 'httpApiKey', name: 'ticket', in: 'query' })).toBe('API key in query (ticket)');
    expect(AsyncSecuritySchemeDescription({ type: 'scramSha256' })).toBe('SASL SCRAM-SHA-256');
    expect(AsyncSecuritySchemeDescription({ type: 'userPassword' })).toBe('User & password');
  });

  it('names the section after the servers protocol', () => {
    expect(AsyncSectionTitle(asyncSpec)).toBe('WebSocket');
    expect(AsyncSectionTitle({ ...asyncSpec, servers: { k: { host: 'kafka', protocol: 'kafka' } } })).toBe('Channels');
  });
});

describe('MessageSchema', () => {
  const messages = asyncSpec.components!.messages! as Record<string, { payload: never }>;

  it('returns plain and referenced schemas as is', () => {
    expect(MessageSchema(messages.clientStart.payload, asyncSpec).schema).toBe(messages.clientStart.payload);
    expect(MessageSchema(messages.serverStart.payload, asyncSpec).schema).toEqual({ $ref: '#/components/schemas/Start' });
    expect(MessageSchema(undefined, asyncSpec)).toEqual({});
  });

  it('unwraps JSON schema compatible multi format schemas', () => {
    expect(MessageSchema(messages.serverError.payload, asyncSpec).schema).toHaveProperty('properties.error');
  });

  it('reports other schema formats', () => {
    expect(MessageSchema({ $ref: '#/components/schemas/Avro' }, asyncSpec)).toEqual({
      unsupportedFormat: 'application/vnd.apache.avro;version=1.9.0',
    });
  });
});

describe('ReplyMessages', () => {
  const operation = (id: string) => (asyncSpec.operations as Record<string, never>)[id];

  it('returns the reply messages of an operation', () => {
    expect(ReplyMessages(asyncSpec, operation('petsEcho')).map(({ id }) => id)).toEqual(['pets/v2/clientAck']);
    expect(ReplyMessages(asyncSpec, operation('sendStart'))).toEqual([]);
  });

  it('defaults to every message of the operation channel', () => {
    const withReply = { ...operation('sendStart') as object, reply: {} } as never;
    expect(ReplyMessages(asyncSpec, withReply).map(({ key }) => key)).toEqual(['clientStart', 'serverStart', 'serverError']);
  });
});
