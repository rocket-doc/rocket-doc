import { OpenAPIObject } from 'openapi3-ts/oas31';
import { describe, expect, it } from 'vitest';
import { AsyncAPIObject } from './asyncapi_types';
import { FilterSchemas, MergeSchemas, SchemaRoute, SchemaUsages, SharedSchemaNames } from './schemas';
import { asyncSpec } from './testdata/asyncapi';

const openapi = {
  openapi: '3.1.0',
  info: { title: 'rest', version: '1' },
  paths: {
    '/trips': {
      post: {
        operationId: 'startTrip',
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
      Start: { properties: { error: { $ref: '#/components/schemas/ServiceError' }, trip_id: { type: 'string' } }, type: 'object' },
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
    expect(entries.map(({ name, originalName, sources }) => [name, originalName, sources])).toEqual([
      ['Pet', 'Pet', ['openapi']],
      ['ServiceError', 'ServiceError', ['openapi']],
      ['Start', 'Start', ['openapi']],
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

  it('keeps both schemas on a name collision, the AsyncAPI one being suffixed', () => {
    const entries = MergeSchemas(openapi, withSchemas(asyncSpec, { Pet: { type: 'string' } }));
    const pets = entries.filter(({ originalName }) => originalName === 'Pet');
    expect(pets.map(({ name, sources }) => [name, sources])).toEqual([
      ['Pet', ['openapi']],
      ['Pet (AsyncAPI)', ['asyncapi']],
    ]);
    expect(pets[1].schema).toEqual({ type: 'string' });
  });

  it('does not merge schemas referencing colliding schemas', () => {
    const asyncapi = withSchemas(asyncSpec, { ServiceError: { type: 'string' } });
    expect([...SharedSchemaNames(openapi, asyncapi)]).toEqual([]);
    expect(MergeSchemas(openapi, asyncapi).map(({ name }) => name)).toEqual([
      'Avro', 'Pet', 'ServiceError', 'ServiceError (AsyncAPI)', 'Start', 'Start (AsyncAPI)',
    ]);
  });

  it('finds a free suffix', () => {
    const spec = {
      ...openapi,
      components: { schemas: { ...openapi.components?.schemas, 'Pet (AsyncAPI)': { type: 'integer' } } },
    } as OpenAPIObject;
    const names = MergeSchemas(spec, withSchemas(asyncSpec, { Pet: { type: 'string' } })).map(({ name }) => name);
    expect(names).toContain('Pet (AsyncAPI 2)');
  });
});

describe('FilterSchemas', () => {
  it('filters by name, case insensitively', () => {
    expect(FilterSchemas(MergeSchemas(openapi, null), 'error').map(({ name }) => name)).toEqual(['ServiceError']);
    expect(FilterSchemas(MergeSchemas(openapi, null), '')).toHaveLength(3);
  });
});

describe('SchemaRoute', () => {
  it('encodes the name', () => {
    expect(SchemaRoute('Pet (AsyncAPI)')).toBe('/schemas/Pet%20(AsyncAPI)');
  });
});

describe('SchemaUsages', () => {
  const entries = MergeSchemas(openapi, asyncSpec);
  const entry = (name: string) => entries.find((e) => e.name === name)!;
  const usages = (name: string) => {
    const { operations, messages } = SchemaUsages(entry(name), openapi, asyncSpec);
    return { operations: operations.map(({ operationId }) => operationId), messages: messages.map(({ id }) => id) };
  };

  it('lists operations and messages using a schema directly or through other schemas and components', () => {
    expect(usages('ServiceError')).toEqual({
      operations: ['startTrip', 'getError'],
      messages: ['socket/clientStart', 'socket/serverStart', 'socket/serverError', 'rider/v2/clientStart'],
    });
    expect(usages('Start')).toEqual({
      operations: ['startTrip'],
      messages: ['socket/clientStart', 'socket/serverStart', 'rider/v2/clientStart'],
    });
    expect(usages('Pet')).toEqual({ operations: [], messages: [] });
  });

  it('only looks into the documents declaring the schema', () => {
    const merged = MergeSchemas(openapi, withSchemas(asyncSpec, { Pet: { type: 'string' } }));
    const asyncPet = merged.find(({ name }) => name === 'Pet (AsyncAPI)')!;
    expect(SchemaUsages(asyncPet, openapi, asyncSpec).operations).toEqual([]);
  });
});
