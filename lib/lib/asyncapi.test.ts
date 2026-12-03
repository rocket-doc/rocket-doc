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
      { id: 'socket', address: '/socket', title: 'socket' },
      { id: 'rider/v2', address: '/websocket/rider', title: 'Rider' },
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
    const socket = channels[0];
    expect(socket.messages.map(({ actions }) => actions)).toEqual([['receive'], ['send'], ['send']]);
    expect(socket.messages[0].operations.map(({ id }) => id)).toEqual(['receiveStart']);
    expect(socket.operations.map(({ id }) => id)).toEqual(['receiveStart', 'sendStart', 'sendError']);
  });

  it('applies operations without messages to every message of their channel', () => {
    const rider = channels[1];
    expect(rider.messages.map(({ actions }) => actions)).toEqual([['receive'], ['receive', 'send']]);
  });

  it('does not mix up channels sharing a component message', () => {
    const riderStart = FindMessage(asyncSpec, 'rider/v2', 'clientStart');
    expect(riderStart?.operations.map(({ id }) => id)).toEqual(['riderReceive']);
  });

  it('filters channels and messages', () => {
    expect(ExtractChannels(asyncSpec, 'RIDER').map(({ id, messages }) => [id, messages.length])).toEqual([['rider/v2', 2]]);
    expect(ExtractChannels(asyncSpec, 'error').map(({ id, messages }) => [id, messages.map(({ key }) => key)])).toEqual([
      ['socket', ['serverError']],
    ]);
    expect(ExtractChannels(asyncSpec, 'riderEcho')[0].messages.map(({ key }) => key)).toEqual(['clientAck']);
    expect(ExtractChannels(asyncSpec, 'nothing')).toEqual([]);
    expect(ExtractChannels(null)).toEqual([]);
  });

  it('ignores unresolvable references', () => {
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
    expect(results.messages.map(({ id }) => id)).toEqual(['socket/clientStart', 'socket/serverStart', 'rider/v2/clientStart']);
    expect(SearchAsyncAPI(asyncSpec, 'legacy').channels.map(({ id }) => id)).toEqual(['socket']);
    expect(SearchAsyncAPI(asyncSpec, ' ')).toEqual({ channels: [], messages: [] });
  });
});

describe('routes', () => {
  it('encodes channel ids and message keys', () => {
    expect(ChannelRoute('rider/v2')).toBe('/channels/rider%2Fv2');
    expect(MessageRoute('rider/v2', 'client Ack')).toBe('/channels/rider%2Fv2/messages/client%20Ack');
    expect(FindChannel(asyncSpec, 'rider/v2')?.title).toBe('Rider');
    expect(FindChannel(asyncSpec, 'unknown')).toBeNull();
    expect(FindMessage(asyncSpec, 'socket', 'unknown')).toBeNull();
  });
});

describe('servers & security', () => {
  it('returns the servers of a channel, or every server', () => {
    expect(ChannelServers(asyncSpec, FindChannel(asyncSpec, 'socket')!.channel).map(({ name }) => name)).toEqual(['main']);
    expect(ChannelServers(asyncSpec, FindChannel(asyncSpec, 'rider/v2')!.channel).map(({ name }) => name)).toEqual(['main', 'ticket']);
  });

  it('builds server URLs', () => {
    const { ticket } = asyncSpec.servers as Record<string, never>;
    expect(ServerUrl(ticket, '/websocket/rider')).toBe('wss://api.example.com/v1/websocket/rider');
    expect(ServerUrl(ticket, 'rider')).toBe('wss://api.example.com/v1/rider');
    expect(ServerUrl(ticket)).toBe('wss://api.example.com/v1');
  });

  it('resolves security schemes', () => {
    const [{ server }] = ChannelServers(asyncSpec, FindChannel(asyncSpec, 'socket')!.channel);
    expect(ResolveSecurity(asyncSpec, server.security)).toEqual([
      { name: 'bearer', scheme: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    ]);
    expect(ResolveSecurity(asyncSpec, [{ type: 'X509' }])).toEqual([{ name: 'scheme 1', scheme: { type: 'X509' } }]);
    expect(ResolveAsyncSecuritySchemes(asyncSpec).map(({ name }) => name)).toEqual(['bearer', 'ticket']);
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
    expect(ReplyMessages(asyncSpec, operation('riderEcho')).map(({ id }) => id)).toEqual(['rider/v2/clientAck']);
    expect(ReplyMessages(asyncSpec, operation('sendStart'))).toEqual([]);
  });

  it('defaults to every message of the operation channel', () => {
    const withReply = { ...operation('sendStart') as object, reply: {} } as never;
    expect(ReplyMessages(asyncSpec, withReply).map(({ key }) => key)).toEqual(['clientStart', 'serverStart', 'serverError']);
  });
});
