import { OpenAPIObject } from 'openapi3-ts/oas31';
import { createContext } from 'react';
import { AsyncAPIObject } from './asyncapi_types';
import { AppConfig, DefaultConfig, Extensions, UserConfig } from './config';
import { SchemaEntry } from './schemas';
import { ParsedSpec } from './spec_parsing';

export const SpecContext = createContext<{
  // OpenAPI document (REST)
  spec: OpenAPIObject | null;
  setSpec: (spec: OpenAPIObject | null) => void;
  // AsyncAPI document (message driven APIs, eg. websockets), its external references resolved against the
  // OpenAPI document, see ResolveExternalRefs
  asyncSpec: AsyncAPIObject | null;
  setAsyncSpec: (spec: AsyncAPIObject | null) => void;
  // Replaces every loaded document with the given ones (at most one of each kind), eg. on file import
  replaceSpecs: (documents: ParsedSpec[]) => void;
  // Schemas of both documents, merged by name
  schemas: SchemaEntry[];
}>({
  spec: null,
  setSpec: () => { },
  asyncSpec: null,
  setAsyncSpec: () => { },
  replaceSpecs: () => { },
  schemas: [],
});
export const ConfigContext = createContext<Required<AppConfig>>(DefaultConfig);

export const UserConfigContext = createContext<{
  config: UserConfig;
  setConfig: (config: UserConfig) => void;
}>({
  config: {},
  setConfig: () => { },
});

export const ModalContext = createContext<{
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
}>({
  isOpen: false,
  setIsOpen: () => { },
});

export const ExtensionsContext = createContext<Extensions>({});
