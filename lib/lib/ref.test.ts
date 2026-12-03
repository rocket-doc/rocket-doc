import { OpenAPIObject } from 'openapi3-ts/oas31';
import { describe, expect, it } from 'vitest';
import { EncodePointerToken, GetRef, PointerTokens, ResolvePointer } from './ref';

const spec = {
  openapi: '3.1.0',
  info: { title: 'test', version: '1' },
  paths: {
    '/pets/{id}': { get: { operationId: 'getPet' } },
  },
  components: {
    schemas: {
      Pet: { type: 'object', properties: { name: { type: 'string' } } },
      Alias: { $ref: '#/components/schemas/Pet' },
      Loop: { $ref: '#/components/schemas/Loop' },
      'weird~name/with': { type: 'string' },
    },
  },
} as unknown as OpenAPIObject;

describe('GetRef', () => {
  it('returns non references as is', () => {
    const schema = { type: 'string' };
    expect(GetRef(schema, spec)).toEqual([schema, null]);
  });

  it('resolves a local reference', () => {
    expect(GetRef({ $ref: '#/components/schemas/Pet' }, spec)).toEqual([
      spec.components?.schemas?.Pet,
      '#/components/schemas/Pet',
    ]);
  });

  it('follows chained references', () => {
    const [resolved, usedRef] = GetRef({ $ref: '#/components/schemas/Alias' }, spec);
    expect(resolved).toEqual(spec.components?.schemas?.Pet);
    expect(usedRef).toBe('#/components/schemas/Pet');
  });

  it('unescapes JSON pointer tokens', () => {
    expect(GetRef({ $ref: '#/paths/~1pets~1%7Bid%7D/get' }, spec)[0]).toEqual({ operationId: 'getPet' });
    expect(GetRef({ $ref: '#/components/schemas/weird~0name~1with' }, spec)[0]).toEqual({ type: 'string' });
  });

  it('throws on unknown references', () => {
    expect(() => GetRef({ $ref: '#/components/schemas/Unknown' }, spec)).toThrow(/Reference not found/);
  });

  it('throws on external references', () => {
    expect(() => GetRef({ $ref: 'other.yaml#/Pet' }, spec)).toThrow(/External references are not supported/);
  });

  it('throws on circular reference chains', () => {
    expect(() => GetRef({ $ref: '#/components/schemas/Loop' }, spec)).toThrow(/Circular reference/);
  });
});

describe('GetRef on other documents', () => {
  const asyncapi = {
    asyncapi: '3.0.0',
    channels: { 'rider/v2': { messages: { start: { $ref: '#/components/messages/start' } } } },
    components: { messages: { start: { name: 'start', payload: { $ref: '#/components/schemas/Start' } } }, schemas: { Start: { type: 'object' } } },
  };

  it('resolves references against any root document', () => {
    expect(GetRef({ $ref: '#/channels/rider~1v2/messages/start' }, asyncapi)).toEqual([
      asyncapi.components.messages.start,
      '#/components/messages/start',
    ]);
    expect(GetRef(asyncapi.components.messages.start.payload, asyncapi)[0]).toEqual({ type: 'object' });
  });

  it('splits and encodes pointers', () => {
    expect(PointerTokens('#/channels/rider~1v2/messages/a%20b')).toEqual(['channels', 'rider/v2', 'messages', 'a b']);
    expect(PointerTokens('other.yaml#/a')).toEqual([]);
    expect(EncodePointerToken('a~b/c')).toBe('a~0b~1c');
    expect(ResolvePointer(`#/channels/${EncodePointerToken('rider/v2')}`, asyncapi)).toBe(asyncapi.channels['rider/v2']);
  });
});
