import { OpenAPIObject, SchemaObject } from 'openapi3-ts/oas31';
import { describe, expect, it } from 'vitest';
import { ExtractChannels, FindMessage, SearchAsyncAPI } from './asyncapi';
import { AsyncAPIObject } from './asyncapi_types';
import { GenerateExampleStringForSchema } from './example';
import { DocumentLocations, IsExternalRef, ResolveExternalRefs, SplitRef, TargetsOpenAPI } from './external_refs';
import { Language } from './language';
import { GetRef, IsBrokenRefError, TryGetRef } from './ref';
import { FindSchema, MergeSchemas, SchemaUsages } from './schemas';
import { BrokenRefType, ParseType } from './types';

// The OpenAPI document served next to the AsyncAPI one, as `doc.json`
const openapi = {
  openapi: '3.1.0',
  info: { title: 'rest', version: '1' },
  paths: {
    '/pets/{id}': {
      get: {
        operationId: 'getPet',
        responses: { 200: { description: 'ok', content: { 'application/json': { schema: { $ref: '#/components/schemas/pet.Pet' } } } } },
      },
    },
  },
  components: {
    schemas: {
      'pet.Pet': {
        type: 'object',
        properties: {
          name: { type: 'string', example: 'Rex' },
          owner: { $ref: '#/components/schemas/pet.Owner' },
          parent: { $ref: '#/components/schemas/pet.Pet' },
        },
      },
      'pet.Owner': { type: 'object', properties: { email: { type: 'string', example: 'owner@example.com' } } },
      'pet.Status': { type: 'string', enum: ['available', 'sold'] },
      ServiceError: { type: 'object', properties: { code: { type: 'integer' } } },
      Unused: { type: 'object' },
    },
    parameters: {
      PetId: { name: 'id', in: 'path', schema: { $ref: '#/components/schemas/pet.Status' } },
    },
  },
} as unknown as OpenAPIObject;

// AsyncAPI document of the same API: schemas declared by the OpenAPI document are referenced, not copied.
// `ServiceError` is still copied with the same content (older generators), `Ack` only exists here.
const asyncapi = {
  asyncapi: '3.1.0',
  info: { title: 'events', version: '1' },
  channels: {
    pets: {
      address: '/pets',
      messages: {
        petUpdated: { $ref: '#/components/messages/petUpdated' },
        ack: { $ref: '#/components/messages/ack' },
      },
    },
  },
  operations: {
    sendPet: { action: 'send', channel: { $ref: '#/channels/pets' }, messages: [{ $ref: '#/channels/pets/messages/petUpdated' }] },
    receiveAck: { action: 'receive', channel: { $ref: '#/channels/pets' }, messages: [{ $ref: '#/channels/pets/messages/ack' }] },
  },
  components: {
    messages: {
      petUpdated: {
        name: 'pet_updated',
        payload: {
          type: 'object',
          properties: {
            type: { const: 'pet_updated' },
            data: { $ref: 'doc.json#/components/schemas/pet.Pet' },
          },
        },
      },
      ack: { name: 'ack', payload: { $ref: '#/components/schemas/Ack' } },
    },
    schemas: {
      Ack: {
        type: 'object',
        properties: {
          error: { $ref: '#/components/schemas/ServiceError' },
          status: { $ref: 'doc.json#/components/schemas/pet.Status' },
        },
      },
      ServiceError: { type: 'object', properties: { code: { type: 'integer' } } },
    },
  },
} as unknown as AsyncAPIObject;

// Both documents fetched side by side, as `doc.json` and `asyncapi.json`
const locations: DocumentLocations = {
  openapi: 'https://api.example.com/v1/doc.json?enum_varnames=1',
  asyncapi: 'https://api.example.com/v1/asyncapi.json',
};

const resolved = ResolveExternalRefs(asyncapi, openapi, locations)!;

function petPayloadData(spec: AsyncAPIObject): SchemaObject {
  const payload = FindMessage(spec, 'pets', 'petUpdated')!.message.payload as SchemaObject;
  return payload.properties!.data as SchemaObject;
}

describe('SplitRef', () => {
  it('splits the document URI from the fragment', () => {
    expect(SplitRef('doc.json#/components/schemas/a~1b')).toEqual({ uri: 'doc.json', fragment: '#/components/schemas/a~1b' });
    expect(SplitRef('#/components/schemas/Pet')).toEqual({ uri: '', fragment: '#/components/schemas/Pet' });
    expect(SplitRef('doc.json')).toEqual({ uri: 'doc.json', fragment: '' });
    expect(IsExternalRef('../v1/doc.json#/a')).toBe(true);
    expect(IsExternalRef('#/a')).toBe(false);
  });
});

describe('ResolveExternalRefs', () => {
  it('resolves references to the OpenAPI schemas, and the schemas they reference', () => {
    expect(petPayloadData(resolved)).toEqual({ $ref: '#/components/schemas/pet.Pet' });

    const [pet, usedRef] = GetRef<SchemaObject>(petPayloadData(resolved), resolved);
    expect(usedRef).toBe('#/components/schemas/pet.Pet');
    expect(pet).toEqual(openapi.components!.schemas!['pet.Pet']);
    expect(GetRef(pet.properties!.owner, resolved)[0]).toEqual(openapi.components!.schemas!['pet.Owner']);

    const ack = resolved.components!.schemas!.Ack as SchemaObject;
    expect(ack.properties!.status).toEqual({ $ref: '#/components/schemas/pet.Status' });
    expect(Object.keys(resolved.components!.schemas!).sort())
      .toEqual(['Ack', 'ServiceError', 'pet.Owner', 'pet.Pet', 'pet.Status']);
  });

  it('renders the payload and its example from the OpenAPI schemas', () => {
    const data = ParseType(petPayloadData(resolved), resolved);
    expect(data.refStack).toEqual(['#/components/schemas/pet.Pet']);
    const owner = ParseType(data.underlyingObject!.properties!.owner, resolved, data.refStack);
    expect(owner.refStack).toEqual(['#/components/schemas/pet.Pet', '#/components/schemas/pet.Owner']);
    expect(owner.underlyingObject).toEqual(openapi.components!.schemas!['pet.Owner']);

    const payload = FindMessage(resolved, 'pets', 'petUpdated')!.message.payload as SchemaObject;
    const example = JSON.parse(GenerateExampleStringForSchema(payload, resolved, Language.JSON));
    expect(example.data).toMatchObject({ name: 'Rex', owner: { email: 'owner@example.com' } });
  });

  it('lists the referenced OpenAPI schemas once, used by the REST operations and the AsyncAPI messages', () => {
    const entries = MergeSchemas(openapi, resolved);
    expect(entries.map(({ name, sources }) => `${name}:${sources.join('+')}`)).toEqual([
      'Ack:asyncapi',
      'pet.Owner:openapi+asyncapi',
      'pet.Pet:openapi+asyncapi',
      'pet.Status:openapi+asyncapi',
      'ServiceError:openapi+asyncapi',
      'Unused:openapi',
    ]);

    const owner = FindSchema(entries, 'asyncapi', 'pet.Owner')!;
    expect(owner.source).toBe('openapi');
    const usages = SchemaUsages(owner, openapi, resolved);
    expect(usages.operations.map(({ operationId }) => operationId)).toEqual(['getPet']);
    expect(usages.messages.map(({ id }) => id)).toEqual(['pets/petUpdated']);

    const status = SchemaUsages(FindSchema(entries, 'openapi', 'pet.Status')!, openapi, resolved);
    expect(status.messages.map(({ id }) => id)).toEqual(['pets/ack']);
  });

  it('keeps the channels, messages and search of the document', () => {
    expect(ExtractChannels(resolved).flatMap(({ messages }) => messages.map(({ id, actions }) => `${id}:${actions}`)))
      .toEqual(['pets/petUpdated:send', 'pets/ack:receive']);
    expect(SearchAsyncAPI(resolved, 'pet_updated').messages.map(({ id }) => id)).toEqual(['pets/petUpdated']);
  });

  it('does not modify the given documents', () => {
    expect(petPayloadData(asyncapi)).toEqual({ $ref: 'doc.json#/components/schemas/pet.Pet' });
    expect(Object.keys(asyncapi.components!.schemas!)).toEqual(['Ack', 'ServiceError']);
  });

  it('returns the document as is when there is nothing to resolve', () => {
    expect(ResolveExternalRefs(asyncapi, null, locations)).toBe(asyncapi);
    expect(ResolveExternalRefs(null, openapi, locations)).toBeNull();
    expect(ResolveExternalRefs(resolved, openapi, locations)).toBe(resolved);
  });

  it('imports a schema under another name when the AsyncAPI document declares a different one', () => {
    const spec = {
      ...asyncapi,
      components: { ...asyncapi.components, schemas: { ...asyncapi.components!.schemas, 'pet.Owner': { type: 'string' } } },
    } as AsyncAPIObject;
    const result = ResolveExternalRefs(spec, openapi, locations)!;
    const pet = result.components!.schemas!['pet.Pet'] as SchemaObject;
    expect(pet.properties!.owner).toEqual({ $ref: '#/components/schemas/pet.Owner (OpenAPI)' });
    expect(result.components!.schemas!['pet.Owner']).toEqual({ type: 'string' });
    expect(result.components!.schemas!['pet.Owner (OpenAPI)']).toEqual(openapi.components!.schemas!['pet.Owner']);
  });

  it('inlines references to other OpenAPI components, and keeps the unresolved ones', () => {
    const spec = {
      asyncapi: '3.1.0',
      info: { title: 'events', version: '1' },
      components: {
        schemas: {
          Param: { $ref: 'doc.json#/components/parameters/PetId' },
          Name: { $ref: 'doc.json#/components/schemas/pet.Pet/properties/name' },
          Missing: { $ref: 'doc.json#/components/schemas/Missing' },
          Whole: { $ref: 'doc.json' },
        },
      },
    } as unknown as AsyncAPIObject;
    const schemas = ResolveExternalRefs(spec, openapi, locations)!.components!.schemas!;
    expect(schemas.Param).toEqual({ name: 'id', in: 'path', schema: { $ref: '#/components/schemas/pet.Status' } });
    expect(schemas.Name).toEqual({ $ref: '#/components/schemas/pet.Pet/properties/name' });
    expect(GetRef(schemas.Name, { components: { schemas } })[0]).toEqual({ type: 'string', example: 'Rex' });
    expect(schemas.Missing).toEqual({ $ref: 'doc.json#/components/schemas/Missing' });
    expect(schemas.Whole).toEqual({ $ref: 'doc.json' });
  });

  it('decodes and encodes JSON pointer tokens', () => {
    const rest = { ...openapi, components: { schemas: { 'a/b~c': { type: 'boolean' } } } } as unknown as OpenAPIObject;
    const spec = {
      asyncapi: '3.1.0',
      info: { title: 'events', version: '1' },
      components: { schemas: { Flag: { $ref: 'doc.json#/components/schemas/a~1b~0c' } } },
    } as unknown as AsyncAPIObject;
    const result = ResolveExternalRefs(spec, rest, locations)!;
    expect(result.components!.schemas!.Flag).toEqual({ $ref: '#/components/schemas/a~1b~0c' });
    expect(GetRef(result.components!.schemas!.Flag, result)[0]).toEqual({ type: 'boolean' });
  });
});

describe('TargetsOpenAPI', () => {
  it('resolves the URI against the AsyncAPI document URL, queries ignored', () => {
    expect(TargetsOpenAPI('doc.json', locations)).toBe(true);
    expect(TargetsOpenAPI('./doc.json?enum_varnames=1', locations)).toBe(true);
    expect(TargetsOpenAPI('/v1/doc.json', locations)).toBe(true);
    expect(TargetsOpenAPI('https://api.example.com/v1/doc.json', locations)).toBe(true);
  });

  it('rejects the URIs of other documents', () => {
    expect(TargetsOpenAPI('', locations)).toBe(false);
    expect(TargetsOpenAPI('common.json', locations)).toBe(false);
    expect(TargetsOpenAPI('../doc.json', locations)).toBe(false);
    expect(TargetsOpenAPI('https://other.example.com/v1/doc.json', locations)).toBe(false);
    expect(TargetsOpenAPI('doc.json', { asyncapi: locations.asyncapi })).toBe(false);
    expect(TargetsOpenAPI('doc.json', {})).toBe(false);
  });

  it('compares file names when the documents are not both fetched, eg. imported files', () => {
    expect(TargetsOpenAPI('doc.json', { openapi: 'doc.json', asyncapi: 'asyncapi.json' })).toBe(true);
    expect(TargetsOpenAPI('./schemas/doc.json', { openapi: 'doc.json' })).toBe(true);
    expect(TargetsOpenAPI('openapi.json', { openapi: 'doc.json', asyncapi: 'asyncapi.json' })).toBe(false);
  });
});

describe('external references to another document', () => {
  it('are kept, and rendered as broken references', () => {
    const elsewhere = { openapi: 'https://api.example.com/v1/openapi.json', asyncapi: locations.asyncapi };
    const result = ResolveExternalRefs(asyncapi, openapi, elsewhere)!;
    expect(petPayloadData(result)).toEqual({ $ref: 'doc.json#/components/schemas/pet.Pet' });
    expect(Object.keys(result.components!.schemas!)).toEqual(['Ack', 'ServiceError']);
    expect(ParseType(petPayloadData(result), result)).toMatchObject({ rootType: BrokenRefType });
  });

  it('only resolves the references targeting the OpenAPI document', () => {
    const spec = {
      asyncapi: '3.1.0',
      info: { title: 'events', version: '1' },
      components: {
        schemas: {
          Pet: { $ref: 'doc.json#/components/schemas/pet.Pet' },
          Error: { $ref: 'common.json#/components/schemas/ServiceError' },
        },
      },
    } as unknown as AsyncAPIObject;
    const schemas = ResolveExternalRefs(spec, openapi, locations)!.components!.schemas!;
    expect(schemas.Pet).toEqual({ $ref: '#/components/schemas/pet.Pet' });
    expect(schemas.Error).toEqual({ $ref: 'common.json#/components/schemas/ServiceError' });
  });
});

describe('external references without OpenAPI document', () => {
  // AsyncAPI document loaded alone, or imported alone
  it('are rendered as broken references naming the schema', () => {
    const data = ParseType(petPayloadData(asyncapi), asyncapi);
    expect(data).toMatchObject({
      rootType: BrokenRefType,
      fullTypeString: 'broken reference [doc.json#/components/schemas/pet.Pet]',
    });
    expect(TryGetRef(petPayloadData(asyncapi), asyncapi)).toBeUndefined();
    try {
      GetRef(petPayloadData(asyncapi), asyncapi);
    } catch (error) {
      expect(IsBrokenRefError(error)).toBe(true);
    }
  });

  it('give null examples and do not break indexes', () => {
    const payload = FindMessage(asyncapi, 'pets', 'petUpdated')!.message.payload as SchemaObject;
    expect(JSON.parse(GenerateExampleStringForSchema(payload, asyncapi, Language.JSON))).toEqual({ type: 'pet_updated', data: null });

    const entries = MergeSchemas(null, asyncapi);
    expect(entries.map(({ name }) => name)).toEqual(['Ack', 'ServiceError']);
    const ack = SchemaUsages(FindSchema(entries, 'asyncapi', 'Ack')!, null, asyncapi);
    expect(ack.messages.map(({ id }) => id)).toEqual(['pets/ack']);
    expect(SearchAsyncAPI(asyncapi, 'pet').messages.map(({ id }) => id)).toEqual(['pets/petUpdated']);
  });
});
