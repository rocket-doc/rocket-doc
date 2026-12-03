import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { CountMessages, ExtractChannels } from './asyncapi';
import { GetRef } from './ref';
import { MergeSchemas } from './schemas';
import { ParseSpecDocument, SpecDocument } from './spec_parsing';

// The bundled examples are loaded by the dev app, they must stay valid
function loadExample(name: string) {
  const path = resolve(__dirname, '../../src/examples', name);
  return ParseSpecDocument(readFileSync(path, 'utf8'), path);
}

function collectRefs(value: unknown, refs: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((item) => collectRefs(item, refs));
  else if (typeof value === 'object' && value !== null) {
    Object.entries(value).forEach(([key, child]) => (key === '$ref' ? refs.push(child as string) : collectRefs(child, refs)));
  }
  return refs;
}

describe('bundled examples', () => {
  const asyncapi = loadExample('fleet-websocket.asyncapi.yaml');
  const openapi = loadExample('fleet-rest.openapi.yaml');

  it('are detected', () => {
    expect(asyncapi.kind).toBe('asyncapi');
    expect(openapi.kind).toBe('openapi');
  });

  it.each([['asyncapi', asyncapi.spec], ['openapi', openapi.spec]] as [string, SpecDocument][])(
    'only hold resolvable references (%s)',
    (_, spec) => {
      collectRefs(spec).forEach((ref) => expect(() => GetRef({ $ref: ref }, spec), ref).not.toThrow());
    }
  );

  it('give every message a direction', () => {
    if (asyncapi.kind !== 'asyncapi' || openapi.kind !== 'openapi') throw new Error('unexpected kinds');
    const channels = ExtractChannels(asyncapi.spec);
    expect(channels).toHaveLength(4);
    expect(CountMessages(channels)).toBe(27);
    channels.forEach(({ messages }) => messages.forEach(({ id, actions }) => expect(actions, id).toHaveLength(1)));

    // fleet.Vehicle differs, fleet.Trip references it: both are listed twice
    const suffixed = MergeSchemas(openapi.spec, asyncapi.spec).filter(({ name, originalName }) => name !== originalName);
    expect(suffixed.map(({ name }) => name)).toEqual(['fleet.Trip (AsyncAPI)', 'fleet.Vehicle (AsyncAPI)']);
  });
});
