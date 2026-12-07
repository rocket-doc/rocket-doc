import { OpenAPIObject } from 'openapi3-ts/oas31';
import { describe, expect, it } from 'vitest';
import { AsyncAPIObject } from './asyncapi_types';
import { FilterSchemas, FindSchema, MergeSchemas, SchemaRoute, SchemaUsages, SharedSchemaNames } from './schemas';
import { asyncSpec } from './testdata/asyncapi';

const openapi = {
  openapi: '3.1.0',
  info: { title: 'rest', version: '1' },
  paths: {
    '/orders': {
      post: {
        operationId: 'startOrder',
        requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Start' } } } },
      },
    },
    '/errors': {
      get: { operationId: 'getError', responses: { default: { $ref: '#/components/responses/Error' } } },
    },
    '/pets': {
      get: { operationId: 'getPets', responses: { 200: { description: 'ok' } } },
    },
  },
  components: {
    schemas: {
      // Same content as in the AsyncAPI document, including the referenced ServiceError
      Start: { properties: { error: { $ref: '#/components/schemas/ServiceError' }, order_id: { type: 'string' } }, type: 'object' },
      ServiceError: { type: 'object', properties: { code: { type: 'integer' }, message: { type: 'string' } } },
      Pet: { type: 'object' },
    },
    responses: {
      Error: { description: 'error', content: { 'application/json': { schema: { $ref: '#/components/schemas/ServiceError' } } } },
    },
  },
} as unknown as OpenAPIObject;

function withSchemas(spec: AsyncAPIObject, schemas: Record<string, unknown>): AsyncAPIObject {
  return { ...spec, components: { ...spec.components, schemas: { ...spec.components?.schemas, ...schemas } } } as AsyncAPIObject;
}

describe('MergeSchemas', () => {
  it('keeps OpenAPI schemas as is', () => {
    const entries = MergeSchemas(openapi, null);
    expect(entries.map(({ name, source, sources }) => [name, source, sources])).toEqual([
      ['Pet', 'openapi', ['openapi']],
      ['ServiceError', 'openapi', ['openapi']],
      ['Start', 'openapi', ['openapi']],
    ]);
    expect(entries[0].document).toBe(openapi);
  });

  it('keeps AsyncAPI schemas as is when alone', () => {
    const entries = MergeSchemas(null, asyncSpec);
    expect(entries.map(({ name, sources }) => [name, sources])).toEqual([
      ['Avro', ['asyncapi']],
      ['ServiceError', ['asyncapi']],
      ['Start', ['asyncapi']],
    ]);
    expect(entries[0].document).toBe(asyncSpec);
  });

  it('deduplicates schemas with the same content, whatever the keys order', () => {
    const entries = MergeSchemas(openapi, asyncSpec);
    expect(entries.map(({ name, sources }) => [name, sources])).toEqual([
      ['Avro', ['asyncapi']],
      ['Pet', ['openapi']],
      ['ServiceError', ['openapi', 'asyncapi']],
      ['Start', ['openapi', 'asyncapi']],
    ]);
    expect(entries.find(({ name }) => name === 'Start')?.document).toBe(openapi);
  });

  it('keeps both schemas on a name collision, each in its own namespace', () => {
    const entries = MergeSchemas(openapi, withSchemas(asyncSpec, { Pet: { type: 'string' } }));
    const pets = entries.filter(({ name }) => name === 'Pet');
    expect(pets.map(({ source, sources }) => [source, sources])).toEqual([
      ['openapi', ['openapi']],
      ['asyncapi', ['asyncapi']],
    ]);
    expect(pets[1].schema).toEqual({ type: 'string' });
    expect(pets.map(SchemaRoute)).toEqual(['/schemas/Pet', '/asyncapi/schemas/Pet']);
  });

  it('does not merge schemas referencing colliding schemas', () => {
    const asyncapi = withSchemas(asyncSpec, { ServiceError: { type: 'string' } });
    expect([...SharedSchemaNames(openapi, asyncapi)]).toEqual([]);
    expect(MergeSchemas(openapi, asyncapi).map(({ name, source }) => `${source}:${name}`)).toEqual([
      'asyncapi:Avro', 'openapi:Pet', 'openapi:ServiceError', 'asyncapi:ServiceError', 'openapi:Start', 'asyncapi:Start',
    ]);
  });
});

describe('FindSchema', () => {
  it('finds a schema from the routes of the documents declaring it', () => {
    const entries = MergeSchemas(openapi, asyncSpec);
    // Shared schemas are reachable from both namespaces, so that AsyncAPI links never depend on the OpenAPI document
    expect(FindSchema(entries, 'asyncapi', 'Start')).toBe(FindSchema(entries, 'openapi', 'Start'));
    expect(FindSchema(entries, 'asyncapi', 'Start')?.document).toBe(openapi);
    expect(FindSchema(entries, 'openapi', 'Avro')).toBeNull();
    expect(FindSchema(entries, 'asyncapi', 'Avro')?.document).toBe(asyncSpec);
    expect(FindSchema(entries, 'asyncapi', 'Pet')).toBeNull();
  });
});

describe('FilterSchemas', () => {
  it('filters by name, case insensitively', () => {
    expect(FilterSchemas(MergeSchemas(openapi, null), 'error').map(({ name }) => name)).toEqual(['ServiceError']);
    expect(FilterSchemas(MergeSchemas(openapi, null), '')).toHaveLength(3);
  });
});

describe('SchemaRoute', () => {
  it('encodes the name in the namespace of its document', () => {
    expect(SchemaRoute({ name: 'Pet Store', source: 'openapi' })).toBe('/schemas/Pet%20Store');
    expect(SchemaRoute({ name: 'a/b', source: 'asyncapi' })).toBe('/asyncapi/schemas/a%2Fb');
  });
});

describe('SchemaUsages', () => {
  const entries = MergeSchemas(openapi, asyncSpec);
  const entry = (name: string) => FindSchema(entries, 'openapi', name)!;
  const usages = (name: string) => {
    const { operations, messages } = SchemaUsages(entry(name), openapi, asyncSpec);
    return { operations: operations.map(({ operationId }) => operationId), messages: messages.map(({ id }) => id) };
  };

  it('lists operations and messages using a schema directly or through other schemas and components', () => {
    expect(usages('ServiceError')).toEqual({
      operations: ['startOrder', 'getError'],
      messages: ['store/clientStart', 'store/serverStart', 'store/serverError', 'pets/v2/clientStart'],
    });
    expect(usages('Start')).toEqual({
      operations: ['startOrder'],
      messages: ['store/clientStart', 'store/serverStart', 'pets/v2/clientStart'],
    });
    expect(usages('Pet')).toEqual({ operations: [], messages: [] });
  });

  it('only looks into the documents declaring the schema', () => {
    const merged = MergeSchemas(openapi, withSchemas(asyncSpec, { Pet: { type: 'string' } }));
    const asyncPet = FindSchema(merged, 'asyncapi', 'Pet')!;
    expect(SchemaUsages(asyncPet, openapi, asyncSpec).operations).toEqual([]);
  });
});
