import { OpenAPIObject } from 'openapi3-ts/oas31';
import { describe, expect, it } from 'vitest';
import { ExtractChannels, FindMessage } from './asyncapi';
import { AsyncAPIObject } from './asyncapi_types';
import { GenerateExampleStringForSchema } from './example';
import { Language } from './language';
import { ExtractOperations, FindOperation, FlattenOperations } from './operations';
import { BrokenRefError, GetRef, IsBrokenRefError, ResolveRef, TryGetRef } from './ref';
import { SpecDocument } from './spec_parsing';
import { BrokenRefType, ParseType } from './types';

// Broken references are handled the same way for both kinds of documents, see README.md "Broken references"
const openapi = {
  openapi: '3.1.0',
  info: { title: 'broken', version: '1' },
  paths: {
    '/ok': { get: { responses: {} } },
    '/broken': { $ref: '#/components/pathItems/missing' },
  },
  components: {
    schemas: {
      Pet: { type: 'object', properties: { owner: { $ref: '#/components/schemas/Missing' }, name: { type: 'string' } } },
    },
  },
} as unknown as OpenAPIObject;

const asyncapi = {
  asyncapi: '3.0.0',
  info: { title: 'broken', version: '1' },
  channels: {
    pets: { messages: { ok: { payload: { type: 'object' } }, broken: { $ref: '#/components/messages/missing' } } },
  },
  components: {
    schemas: {
      Pet: { type: 'object', properties: { owner: { $ref: '#/components/schemas/Missing' }, name: { type: 'string' } } },
    },
  },
} as unknown as AsyncAPIObject;

const documents: [string, SpecDocument][] = [['openapi', openapi], ['asyncapi', asyncapi]];

describe('broken references', () => {
  it('throw a BrokenRefError carrying the reference', () => {
    const resolve = () => GetRef({ $ref: '#/nope' }, openapi);
    expect(resolve).toThrow(BrokenRefError);
    try {
      resolve();
    } catch (error) {
      expect(IsBrokenRefError(error) && error.ref).toBe('#/nope');
    }
    expect(TryGetRef({ $ref: '#/nope' }, openapi)).toBeUndefined();
    expect(ResolveRef({ $ref: '#/nope' }, openapi).error?.ref).toBe('#/nope');
    expect(ResolveRef({ $ref: '#/info' }, openapi).value).toBe(openapi.info);
  });

  it.each(documents)('are rendered in place in schemas (%s)', (_, document) => {
    const pet = ParseType({ $ref: '#/components/schemas/Pet' }, document);
    const owner = ParseType(pet.underlyingObject!.properties!.owner, document, pet.refStack);
    expect(owner).toMatchObject({ rootType: BrokenRefType, fullTypeString: 'broken reference [#/components/schemas/Missing]' });
    expect(ParseType({ oneOf: [{ $ref: '#/missing' }, { type: 'string' }] }, document).underlyingObjects).toHaveLength(2);
  });

  it.each(documents)('give null examples (%s)', (_, document) => {
    const example = GenerateExampleStringForSchema({ $ref: '#/components/schemas/Pet' }, document, Language.JSON);
    expect(JSON.parse(example)).toEqual({ owner: null, name: 'string' });
    expect(GenerateExampleStringForSchema({ $ref: '#/missing' }, document, Language.JSON)).toBe('null');
  });

  it('are skipped by indexes, and their pages are not found', () => {
    expect(FlattenOperations(ExtractOperations(openapi)).map(({ path }) => path)).toEqual(['/ok']);
    expect(FindOperation(openapi, 'path', 'get', '/broken')).toBeNull();
    expect(ExtractChannels(asyncapi)[0].messages.map(({ key }) => key)).toEqual(['ok']);
    expect(FindMessage(asyncapi, 'pets', 'broken')).toBeNull();
  });
});
