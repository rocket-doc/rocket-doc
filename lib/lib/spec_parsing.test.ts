import { describe, expect, it } from 'vitest';
import { DetectSpec, IsAsyncAPIDocument, ParseSpecContent, ParseSpecDocument } from './spec_parsing';

const json = '{"openapi":"3.1.0","info":{"title":"json spec","version":"1"}}';
const yaml = 'openapi: 3.1.0\ninfo:\n  title: yaml spec\n  version: "1"\n';

describe('ParseSpecContent', () => {
  it('parses JSON without hint', () => {
    expect(ParseSpecContent(json).info.title).toBe('json spec');
  });

  it('parses YAML from a media type hint', () => {
    expect(ParseSpecContent(yaml, 'application/yaml').info.title).toBe('yaml spec');
  });

  it('parses YAML from a file name hint', () => {
    expect(ParseSpecContent(yaml, 'openapi.YML').info.title).toBe('yaml spec');
  });

  it('falls back to YAML when the content is not JSON', () => {
    expect(ParseSpecContent(yaml, 'application/json').info.title).toBe('yaml spec');
  });

  it('throws on invalid content', () => {
    expect(() => ParseSpecContent('{ not: [valid', 'application/json')).toThrow();
  });
});

describe('ParseSpecDocument', () => {
  it('detects OpenAPI documents', () => {
    const parsed = ParseSpecDocument(json);
    expect(parsed.kind).toBe('openapi');
    expect(parsed.spec.info.title).toBe('json spec');
  });

  it('detects AsyncAPI documents, in JSON or YAML', () => {
    expect(ParseSpecDocument('{"asyncapi":"3.1.0","info":{"title":"ws","version":"1"}}').kind).toBe('asyncapi');
    expect(ParseSpecDocument('asyncapi: 3.0.0\ninfo:\n  title: ws\n  version: "1"\n', 'asyncapi.yaml').kind).toBe('asyncapi');
  });

  it('considers documents without version field as OpenAPI ones', () => {
    expect(DetectSpec({ info: {} }).kind).toBe('openapi');
  });

  it('rejects AsyncAPI 2 documents and non objects', () => {
    expect(() => DetectSpec({ asyncapi: '2.6.0' })).toThrow(/only 3.x is supported/);
    expect(() => DetectSpec([])).toThrow(/not an object/);
    expect(() => DetectSpec('openapi')).toThrow(/not an object/);
  });

  it('identifies AsyncAPI documents', () => {
    expect(IsAsyncAPIDocument({ asyncapi: '3.0.0' })).toBe(true);
    expect(IsAsyncAPIDocument({ openapi: '3.1.0' })).toBe(false);
    expect(IsAsyncAPIDocument(null)).toBe(false);
  });
});
