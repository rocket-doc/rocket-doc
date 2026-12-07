import { readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { CountMessages, ExtractChannels } from './asyncapi';
import { GetRef } from './ref';
import { FindSchema, MergeSchemas } from './schemas';
import { ParseSpecDocument } from './spec_parsing';

// The bundled examples are loaded by the dev app, they must stay valid
const examplesDir = resolve(__dirname, '../../src/examples');

function loadExample(name: string) {
  const path = resolve(examplesDir, name);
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
  it.each(readdirSync(examplesDir))('only hold resolvable references (%s)', (name) => {
    const { spec } = loadExample(name);
    collectRefs(spec).forEach((ref) => expect(() => GetRef({ $ref: ref }, spec), ref).not.toThrow());
  });

  it('pair petstore-events.yaml with petstore.yaml', () => {
    const asyncapi = loadExample('petstore-events.yaml');
    const openapi = loadExample('petstore.yaml');
    if (asyncapi.kind !== 'asyncapi' || openapi.kind !== 'openapi') throw new Error('unexpected kinds');

    const channels = ExtractChannels(asyncapi.spec);
    expect(channels.map(({ id }) => id)).toEqual(['pets', 'pet', 'orders']);
    expect(CountMessages(channels)).toBe(11);
    channels.forEach(({ messages }) => messages.forEach(({ id, actions }) => expect(actions, id).toHaveLength(1)));

    // Pet and Error are identical in both documents and listed once, Pets differs and is listed twice
    const schemas = MergeSchemas(openapi.spec, asyncapi.spec);
    expect(FindSchema(schemas, 'asyncapi', 'Pet')?.sources).toEqual(['openapi', 'asyncapi']);
    expect(FindSchema(schemas, 'asyncapi', 'Error')?.sources).toEqual(['openapi', 'asyncapi']);
    expect(schemas.filter(({ name }) => name === 'Pets').map(({ source }) => source)).toEqual(['openapi', 'asyncapi']);
  });
});
