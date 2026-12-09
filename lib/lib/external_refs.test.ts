import { OpenAPIObject, SchemaObject } from 'openapi3-ts/oas31';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExtractChannels, FindMessage, SearchAsyncAPI } from './asyncapi';
import { AsyncAPIObject } from './asyncapi_types';
import { GenerateExampleStringForSchema } from './example';
import {
  DocumentLocations,
  ExternalDocumentFetcher,
  ExternalRefAllowList,
  FetchExternalDocuments,
  HasExternalRefs,
  IsExternalRef,
  ResolveExternalRefs,
  SplitRef,
  TargetsOpenAPI,
} from './external_refs';
import { Language } from './language';
import { GetRef, IsBrokenRefError, TryGetRef } from './ref';
import { FindSchema, MergeSchemas, SchemaUsages } from './schemas';
import { BrokenRefType, ParseType } from './types';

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

function asyncapiWith(schemas: Record<string, unknown>): AsyncAPIObject {
  return { asyncapi: '3.1.0', info: { title: 'events', version: '1' }, components: { schemas } } as unknown as AsyncAPIObject;
}

const files: Record<string, unknown> = {
  'https://api.example.com/v1/common.json': {
    $defs: {
      Error: { type: 'object', properties: { code: { type: 'integer' }, detail: { $ref: 'detail.json' } } },
      Node: { type: 'object', properties: { next: { $ref: '#/$defs/Node' }, pet: { $ref: 'doc.json#/components/schemas/pet.Owner' } } },
    },
  },
  'https://api.example.com/v1/detail.json': { type: 'string', example: 'boom' },
  'https://api.example.com/v1/a.json': { type: 'object', properties: { b: { $ref: 'b.json' } } },
  'https://api.example.com/v1/b.json': { type: 'object', properties: { a: { $ref: 'a.json' } } },
  'https://schemas.example.org/pet.json': { type: 'object', properties: { tag: { type: 'string' } } },
  'https://api.example.com/v1/tag.schema.json': { type: 'string', enum: ['dog', 'cat'] },
};

function fakeFetch() {
  const fetched: string[] = [];
  const fetchDocument = async (url: URL) => {
    fetched.push(url.href);
    if (!(url.href in files)) throw new Error('unexpected status 404');
    return files[url.href];
  };
  return { fetched, fetchDocument };
}

const sameOrigin = ExternalRefAllowList([locations.openapi!, locations.asyncapi!]);

async function load(spec: AsyncAPIObject, isAllowed = sameOrigin) {
  const { fetched, fetchDocument } = fakeFetch();
  const { documents, errors } = await FetchExternalDocuments(spec, locations, fetchDocument, isAllowed);
  return { fetched, errors, resolved: ResolveExternalRefs(spec, openapi, locations, documents)! };
}

describe('FetchExternalDocuments', () => {
  it('fetches each document once, whatever the number of references to it', async () => {
    const { fetched, errors, resolved } = await load(asyncapiWith({
      A: { $ref: 'common.json#/$defs/Error' },
      B: { $ref: './common.json#/$defs/Error' },
      C: { $ref: 'https://api.example.com/v1/common.json#/$defs/Node' },
    }));
    expect(fetched.sort()).toEqual(['https://api.example.com/v1/common.json', 'https://api.example.com/v1/detail.json']);
    expect(errors).toEqual([]);

    const schemas = resolved.components!.schemas!;
    expect(schemas.A).toEqual({ $ref: '#/components/schemas/Error' });
    expect(schemas.B).toEqual({ $ref: '#/components/schemas/Error' });
    expect(GetRef<SchemaObject>((schemas.Error as SchemaObject).properties!.detail, resolved)[0]).toEqual({ type: 'string', example: 'boom' });
  });

  it('never fetches the OpenAPI document loaded alongside', async () => {
    const { fetched, resolved } = await load(asyncapi);
    expect(fetched).toEqual([]);
    expect(petPayloadData(resolved)).toEqual({ $ref: '#/components/schemas/pet.Pet' });
  });

  it('resolves recursive references, cycles included', async () => {
    const { fetched, resolved } = await load(asyncapiWith({ Node: { $ref: 'common.json#/$defs/Node' }, A: { $ref: 'a.json' } }));
    expect(fetched.filter((url) => url.endsWith('a.json') || url.endsWith('b.json'))).toHaveLength(2);

    const schemas = resolved.components!.schemas! as Record<string, SchemaObject>;
    expect(schemas.A).toEqual({ $ref: '#/components/schemas/a' });
    expect(schemas.a.properties!.b).toEqual({ $ref: '#/components/schemas/b' });
    expect(schemas.b.properties!.a).toEqual({ $ref: '#/components/schemas/a' });
    expect(schemas['Node (common.json)'].properties!.next).toEqual({ $ref: '#/components/schemas/Node (common.json)' });
    expect(schemas['Node (common.json)'].properties!.pet).toEqual({ $ref: '#/components/schemas/pet.Owner' });
    expect(schemas['pet.Owner']).toEqual(openapi.components!.schemas!['pet.Owner']);
  });

  it('does not fetch the hosts which are not allowed', async () => {
    const spec = asyncapiWith({ Pet: { $ref: 'https://schemas.example.org/pet.json' } });
    const denied = await load(spec);
    expect(denied.fetched).toEqual([]);
    expect(denied.errors).toEqual(['https://schemas.example.org/pet.json: host not allowed']);
    expect(ParseType(denied.resolved.components!.schemas!.Pet, denied.resolved)).toMatchObject({ rootType: BrokenRefType });

    const allowed = await load(spec, ExternalRefAllowList([locations.asyncapi!], ['schemas.example.org']));
    expect(allowed.fetched).toEqual(['https://schemas.example.org/pet.json']);
    expect(GetRef(allowed.resolved.components!.schemas!.Pet, allowed.resolved)[0]).toEqual(files['https://schemas.example.org/pet.json']);
  });

  it('renders the documents which could not be fetched as broken references', async () => {
    const { errors, resolved } = await load(asyncapiWith({ Missing: { $ref: 'missing.json#/$defs/X' }, Error: { $ref: 'common.json#/$defs/Error' } }));
    expect(errors).toEqual(['https://api.example.com/v1/missing.json: unexpected status 404']);
    const schemas = resolved.components!.schemas!;
    expect(schemas.Missing).toEqual({ $ref: 'missing.json#/$defs/X' });
    expect(ParseType(schemas.Missing, resolved)).toMatchObject({ rootType: BrokenRefType });
    expect(GetRef(schemas.Error, resolved)[0]).toMatchObject({ type: 'object' });
  });
});

describe('external documents', () => {
  it('keep the reference as written when the target is missing from a fetched JSON schema file', async () => {
    const { errors, resolved } = await load(asyncapiWith({ Missing: { $ref: 'detail.json#/$defs/Pet' } }));
    expect(errors).toEqual([]);
    expect(resolved.components!.schemas!.Missing).toEqual({ $ref: 'detail.json#/$defs/Pet' });
    expect(Object.keys(resolved.components!.schemas!)).toEqual(['Missing']);
  });

  it('are named after their file, without the schema extension', async () => {
    const { resolved } = await load(asyncapiWith({ Tag: { $ref: 'tag.schema.json' } }));
    expect(resolved.components!.schemas!.Tag).toEqual({ $ref: '#/components/schemas/tag' });
  });

  it('are detected', () => {
    expect(HasExternalRefs(asyncapiWith({ A: { $ref: '#/components/schemas/B' } }))).toBe(false);
    expect(HasExternalRefs(asyncapiWith({ A: { $ref: 'common.json#/$defs/Error' } }))).toBe(true);
  });
});

describe('ExternalRefAllowList', () => {
  it('allows the origins of the spec URLs and the given hosts', () => {
    const isAllowed = ExternalRefAllowList(['/v1/doc.json'], ['schemas.example.org', 'https://cdn.example.net'], 'https://api.example.com/doc');
    expect(isAllowed(new URL('https://api.example.com/v2/x.json'))).toBe(true);
    expect(isAllowed(new URL('https://schemas.example.org/x.json'))).toBe(true);
    expect(isAllowed(new URL('https://cdn.example.net/x.json'))).toBe(true);
    expect(isAllowed(new URL('http://api.example.com/x.json'))).toBe(false);
    expect(isAllowed(new URL('https://evil.example.com/x.json'))).toBe(false);
    expect(isAllowed(new URL('file:///etc/x.json'))).toBe(false);
  });
});

describe('ExternalDocumentFetcher', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends the spec credentials to the spec origins only', async () => {
    const fetchMock = vi.fn(async () => new Response('{"type":"string"}', { headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const fetchDocument = ExternalDocumentFetcher(
      { headers: { 'X-ApiKey': 'secret' }, query: { token: 't' } },
      ExternalRefAllowList([locations.asyncapi!], ['schemas.example.org']),
      ExternalRefAllowList([locations.asyncapi!]),
    );

    expect(await fetchDocument(new URL('https://api.example.com/v1/common.json'))).toEqual({ type: 'string' });
    expect(fetchMock).toHaveBeenLastCalledWith('https://api.example.com/v1/common.json?token=t', { headers: { 'X-ApiKey': 'secret' }, method: 'GET' });

    expect(await fetchDocument(new URL('https://schemas.example.org/pet.json'))).toEqual({ type: 'string' });
    expect(fetchMock).toHaveBeenLastCalledWith('https://schemas.example.org/pet.json', { headers: {}, method: 'GET' });

    await expect(fetchDocument(new URL('https://evil.example.com/common.json'))).rejects.toThrow('host not allowed');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('rejects the responses which are not JSON or YAML documents, eg. an HTML fallback page', async () => {
    const fetchDocument = ExternalDocumentFetcher({}, () => true, () => true);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<!DOCTYPE html><html></html>', { headers: { 'content-type': 'text/html' } })));
    await expect(fetchDocument(new URL('https://api.example.com/missing.json'))).rejects.toThrow('not a JSON or YAML document');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('just text', { headers: { 'content-type': 'application/yaml' } })));
    await expect(fetchDocument(new URL('https://api.example.com/text.yaml'))).rejects.toThrow('not a JSON or YAML document');
  });
});
