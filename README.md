# Rocket Doc
Rocket Doc is a React app that generates documentation from OpenAPI 3.1 files, and from AsyncAPI 3 files for message driven APIs (eg. websockets), alone or side by side with the REST documentation.

<img src="doc/rocket-doc.png" alt="Rocket Doc Logo" width="100"/>

The goal of this project is to provide a simple and easy-to-use tool, with minimal dependencies, to allow for a maintainable and customizable documentation generation.

*Here is an example of the UI with Swagger Petstore example*
![Example UI](doc/screenshot.png)

# Table of Contents

- [Rocket Doc](#rocket-doc)
- [Table of Contents](#table-of-contents)
- [Usage](#usage)
  - [As a React Component](#as-a-react-component)
  - [Directly in the Browser](#directly-in-the-browser)
- [Configuration](#configuration)
  - [AppConfig](#appconfig)
  - [Extensions](#extensions)
- [Depencies](#depencies)
  - [Building blocks](#building-blocks)
  - [For code parsing \& formatting](#for-code-parsing--formatting)
- [Features](#features)
- [OpenAPI support map](#openapi-support-map)
  - [Document structure](#document-structure)
  - [Paths \& operations](#paths--operations)
  - [Parameters](#parameters)
  - [Request bodies \& responses](#request-bodies--responses)
  - [Schemas](#schemas)
  - [Security schemes](#security-schemes)
  - [References](#references)
  - [Broken references](#broken-references)
- [AsyncAPI support map](#asyncapi-support-map)
  - [Document structure](#document-structure-1)
  - [Channels, operations \& messages](#channels-operations--messages)
  - [Message direction](#message-direction)
  - [Schemas of both documents](#schemas-of-both-documents)
  - [External references](#external-references)
- [Contributing](#contributing)
  - [Installation](#installation)
  - [Running the Application](#running-the-application)
  - [Quality checks](#quality-checks)
- [License](#license)


# Usage

## As a React Component

You can use Rocket Doc as a React component in your application. First, install the package using yarn or npm:

```bash
yarn add @rocket-doc/app openapi3-ts tailwindcss
# or
npm install @rocket-doc/app openapi3-ts tailwindcss
```

Then, import and use the RocketDoc component in your React application:

```jsx
import React from 'react';
import ReactDOM from 'react-dom';
import { RocketDoc } from '@rocket-doc/app';

ReactDOM.render(
  <RocketDoc
    specUrl="https://api.example.com/openapi.json"
    // Optional, an AsyncAPI 3 document rendered alongside the OpenAPI one
    asyncApiUrl="https://api.example.com/asyncapi.json"
    config={{
      defaultExpandedDepth: 2,
      routerType: "hash"
    }}
  />,
  document.getElementById('root')
);
```

## Directly in the Browser

You can also use Rocket Doc directly in the browser by including a single script and adding a `<rocket-doc />` DOM element.
The standalone bundle embeds React, ReactDOM and the styles, so nothing else is needed:

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/png" href="/rocket-doc.png" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Rocket Doc</title>
    <script crossorigin src="https://unpkg.com/@rocket-doc/app/dist/index.standalone.umd.js"></script>
  </head>
  <body>
    <rocket-doc
     spec-url="https://api.example.com/openapi.json"
     async-api-url="https://api.example.com/asyncapi.json"
     config='{"defaultExpandedDepth": 2, "routerType": "hash"}'
     />
  </body>
</html>
```

`async-api-url` is optional, and `spec-url` may be omitted to document an AsyncAPI only API.

If you already serve React yourself, use `dist/index.umd.js` instead, which expects `React` and `ReactDOM` as globals:

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/png" href="/rocket-doc.png" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Rocket Doc</title>
    <script crossorigin src="https://unpkg.com/react@18/umd/react.development.js"></script>
    <script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.development.js"></script>
    <script crossorigin src="https://unpkg.com/@rocket-doc/app@1.0.1/dist/index.umd.js"></script>
  </head>
  <body>
    <rocket-doc
     spec-url="https://api.example.com/openapi.json"
     config='{"defaultExpandedDepth": 2, "routerType": "hash"}'
     />
  </body>
</html>
```

# Configuration

You can configure the Rocket Doc component using the following options, either as props in the React component or as attributes in the DOM element. All options are optional.
**Object attributes (in the DOM element) should be passed as JSON strings.**


| Prop name                    | Attribute Name                  | Type                     | Description                                                                                                                            |
| ---------------------------- | ------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `config`                     | `config`                        | `AppConfig`              | The application configuration object. This can include various settings to customize the behavior and appearance of the documentation. |
| `logo`                       | `logo`                          | `string`                 | The URL of the logo image to be displayed in the navigation bar.                                                                       |
| `specUrl`                    | `spec-url`                      | `string`                 | The URL of the OpenAPI specification file to be loaded.                                                                                |
| `asyncApiUrl`                | `async-api-url`                 | `string`                 | The URL of an AsyncAPI 3 specification file, rendered alongside the OpenAPI one (or alone). See [AsyncAPI support map](#asyncapi-support-map). |
| `specRequiredSecurity`       | `spec-required-security`        | OpenAPI `SecurityScheme` | The security scheme required to access the specifications (OpenAPI and AsyncAPI, a single set of credentials is asked for both). It matches the OpenAPI specification for a security scheme. |
| `specRequiredSecurityScopes` | `spec-required-security-scopes` | `string[]`               | The scopes required for the security scheme.                                                                                           |
| `externalRefAllowedHosts`    | `external-ref-allowed-hosts`    | `string[]`               | Hosts the [external references](#external-references) of the AsyncAPI document may be fetched from (without credentials), besides the origins of the spec URLs. Comma separated as an attribute. |
| `showFileImport`             | `show-file-import`              | `boolean`                | A boolean flag to show or hide the file import option in the UI.                                                                       |
| `extensions`                 | `extensions`                    | `Extensions`             | An object containing extensions to customize the behavior of the documentation.                                                        |

## AppConfig

The AppConfig object allows you to customize various settings for the Rocket Doc application. Below are the available options:

| Option Name            | Type                  | Default        | Description                                                                              |
| ---------------------- | --------------------- | -------------- | ---------------------------------------------------------------------------------------- |
| `defaultExpandedDepth` | `number`              | `2`            | The default depth to which the documentation tree should be expanded.                    |
| `routerType`           | `'hash' \| 'browser'` | `'hash'`       | The type of router to use for navigation.                                                |
| `basePath`             | `string`              | `''`           | The base path for the application. Useful if the app is served from a subdirectory.      |
| `defaultTitle`         | `string`              | `'Rocket Doc'` | The default title for the documentation pages. Before it is loaded from the OpenAPI file |


## Extensions

The Extensions object allows you to customize the rendering of the Rocket Doc application.
An extension is a function that takes arguments and returns a component to render.
Below are the available options:

| Property     | Type                                                                                                                                                | Description                                                                                                                                                                                                                                                    |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| fieldDetails | `(req: { name: string; schema: SchemaObject; fullSpec: OpenAPIObject \| AsyncAPIObject }) => { component: (null \| React.ComponentType); disablePadding?: boolean; }` | This function is called for every field in a schema.<br/>It takes the name of the field, the OAPI schema and the document declaring it (`fullSpec`: the OpenAPI document, or the AsyncAPI one for message payloads and AsyncAPI schemas). It must return a react component (`null` for no row to be rendered), and an optional boolean to disable left aligment padding. |



# Depencies

The goal of this project is to have minimal dependencies. The following are the dependencies used in this project:

## Building blocks

- [React](https://reactjs.org/)
- [Vite](https://vitejs.dev/)
- [Ant Design](https://ant.design/)
- [Tailwind CSS](https://tailwindcss.com/)
- [Tabler Icons](https://tablericons.com/)
- [React Router DOM](https://www.npmjs.com/package/react-router-dom)


## For code parsing & formatting
- [PrismJS](https://prismjs.com/)
- [Code Editor](https://www.npmjs.com/package/react-simple-code-editor) # Edition overlay for PrismJS
- [Fast XML Parser](https://www.npmjs.com/package/fast-xml-parser)
- [YAML](https://www.npmjs.com/package/yaml)
- [React Markdown](https://www.npmjs.com/package/react-markdown)

# Features

- [x] OpenAPI 3.1 support
- [x] Schema display
- [x] Operations filtering
- [x] Try it out feature
- [x] Code generation for requests
- [x] Syntax highlighting for requests and responses
- [x] Support for loading OpenAPI files from URL
- [x] Support to retain application credentials
- [x] Support for authenticated routes to get OpenAPI files
- [x] Support for OpenAPI extensions
- [x] Support for webhooks
- [x] Dedicated page to manage security keys, shared with "Try it"
- [x] Responsive/mobile layout
- [x] AsyncAPI 3 support (channels, messages and their direction, servers & security), alone or alongside OpenAPI
- [x] Schemas of both documents listed in the sidebar, with the operations & messages using them
- [ ] Websocket "Try it"
- [ ] Support for OAuth 2.0 flows (schemes are documented, tokens must be pasted manually)
- [ ] Customizable theme

# OpenAPI support map

The tables below describe how each part of the [OpenAPI 3.1 specification](https://spec.openapis.org/oas/v3.1.0.html) is
handled. `Full` means the field is used as specified, `Partial` means only part of its semantics is applied (see notes),
and `None` means the field is currently ignored.

## Document structure

| Field                       | Support | Notes                                                                          |
| --------------------------- | ------- | ------------------------------------------------------------------------------ |
| `openapi`                   | Full    | 3.1 documents, 3.0 documents render but 3.0-only semantics are not applied     |
| `info.title` / `version`    | Full    | Shown on the home page and used as document title                              |
| `info.summary`              | Full    | 3.1 only                                                                       |
| `info.description`          | Full    | Rendered as markdown                                                           |
| `info.contact` / `license`  | Full    | Links to email, URL and license identifier/URL                                 |
| `info.termsOfService`       | Full    |                                                                                |
| `servers`                   | Full    | Listed on the home page, used as "Try it" base URLs                            |
| `servers[].variables`       | Full    | `enum` values are offered as a list, other variables are free text             |
| `tags`                      | Partial | `name` drives sidebar grouping and ordering, `description` is not rendered yet  |
| `externalDocs`              | Full    | Shown on the home page and on each operation                                   |
| `webhooks`                  | Full    | Listed in their own sidebar section, with their own routes                     |
| `components.schemas`        | Full    | Referenced from operations, counted on the home page                           |
| `components.securitySchemes`| Full    | See [Security schemes](#security-schemes)                                      |
| `components.*` (others)     | Full    | Resolved through `$ref` where the referring field is supported                  |
| `x-*` extensions            | Partial | Exposed to the `fieldDetails` extension point, plus built-in `x-unit`          |

## Paths & operations

| Field                                  | Support | Notes                                                                |
| -------------------------------------- | ------- | -------------------------------------------------------------------- |
| `paths` + all 8 HTTP methods           | Full    | `get`, `put`, `post`, `delete`, `options`, `head`, `patch`, `trace`   |
| `pathItem.summary` / `description`     | Partial | Operation level values are displayed, path item level ones are not   |
| `pathItem.parameters`                  | Full    | Merged into every operation of the path item                         |
| `pathItem.servers`                     | Full    | Inherited by operations that declare no `servers`                    |
| `operation.operationId`                | Full    | Displayed and searchable                                             |
| `operation.summary` / `description`     | Full    | Description rendered as markdown                                     |
| `operation.tags`                       | Full    | An operation appears under each of its tags                          |
| `operation.deprecated`                 | Full    | Shown as a badge                                                     |
| `operation.servers`                    | Full    | Take precedence over path item and document servers                  |
| `operation.security`                   | Full    | Falls back to the document `security`, alternatives are selectable    |
| `operation.externalDocs`               | Full    |                                                                      |
| `operation.callbacks`                  | None    | Not rendered                                                         |

## Parameters

| Field                                | Support | Notes                                                            |
| ------------------------------------ | ------- | ---------------------------------------------------------------- |
| `in: path` / `query` / `header`       | Full    | Editable in "Try it"                                             |
| `in: cookie`                         | Partial | Documented, but not sent by "Try it" (browser restriction)        |
| `required` / `deprecated`            | Full    |                                                                  |
| `description`                        | Full    | Rendered as markdown                                             |
| `schema`                             | Full    | Drives the input type and the generated example                  |
| `example` / `examples`               | Partial | First example is used as default value                           |
| `content`                            | Partial | Serialized as the raw media type value                           |
| `style` / `explode` / `allowReserved`| None    | Values are sent using the default form/simple serialization       |

## Request bodies & responses

| Field                                | Support | Notes                                                        |
| ------------------------------------ | ------- | ------------------------------------------------------------ |
| `requestBody.content`                | Full    | One tab per media type, with generated examples              |
| `requestBody.required`               | Full    | Shown as a badge                                             |
| `responses` + `default`              | Full    | One section per status code                                  |
| `response.description`               | Full    | Rendered as markdown                                         |
| `response.content`                   | Full    | Schema tree + generated example per media type               |
| `response.headers`                   | Full    | Name, requirement, schema and description                    |
| `response.links`                     | None    | Not rendered                                                 |
| `encoding`                           | None    | Multipart encoding metadata is ignored                       |

## Schemas

| Keyword                                          | Support | Notes                                                        |
| ------------------------------------------------ | ------- | ------------------------------------------------------------ |
| `type` (incl. type arrays), `format`             | Full    | For type arrays the first type drives the example            |
| `properties`, `items`, `required`                | Full    |                                                              |
| `enum`, `const`, `default`, `example`, `examples`| Full    | Used for generated examples                                  |
| `allOf`                                          | Partial | Object branches are merged for display and examples          |
| `oneOf` / `anyOf`                                | Partial | First branch is used for the generated example               |
| `discriminator`                                  | None    |                                                              |
| `nullable` (3.0)                                 | Partial | Prefer 3.1 `type: ["...", "null"]`                           |
| Validation keywords (`minimum`, `pattern`, ...)  | Partial | Displayed as field details, not enforced in "Try it"          |
| `additionalProperties`                           | Partial | Documented, not part of generated examples                   |
| `readOnly` / `writeOnly`                         | None    | Examples include both                                        |
| `xml`                                            | Partial | XML examples are generated from the JSON structure           |

## Security schemes

| Type                          | Support | Notes                                                              |
| ----------------------------- | ------- | ------------------------------------------------------------------ |
| `apiKey` (header/query/cookie)| Full    | Editable per credential profile                                    |
| `http` `basic`                | Full    | Scheme name is matched case-insensitively                          |
| `http` `bearer`               | Full    |                                                                    |
| `http` (other schemes)        | None    | Displayed as not supported yet                                     |
| `mutualTLS`                   | None    | Handled by the browser/OS, nothing to configure                    |
| `oauth2`                      | Partial | Scheme and scopes are documented, no flow is executed              |
| `openIdConnect`               | Partial | Scheme is documented, no flow is executed                          |

Credentials are stored per profile in `localStorage` and shared between the "Security keys" page and "Try it".

## References

| Feature                          | Support | Notes                                                   |
| -------------------------------- | ------- | ------------------------------------------------------- |
| Local `$ref` (`#/...`)           | Full    | Chained references are followed                         |
| JSON pointer escaping (`~0`/`~1`)| Full    | RFC 6901, plus percent-decoding                         |
| Circular `$ref`                  | Full    | Detected, examples stop at the cycle                    |
| Remote/URL `$ref`                | None    | Bundle the document beforehand                          |
| `$ref` siblings (`summary`, ...) | None    | Overrides next to a `$ref` are ignored                  |
| Broken `$ref`                    | Full    | Reported in place, see below                            |

## Broken references

A reference that cannot be resolved (unknown target, remote document or circular chain) is handled the same way in
OpenAPI and AsyncAPI documents:

- the sidebar, the search and the home page counts skip what it points to (a path item, a channel message...), and its
  page is reported as not found,
- schemas render it in place as `broken reference [#/...]`, the rest of the schema stays readable, and examples use
  `null` for it,
- tables of referenced items (parameters, headers, channel parameters, servers, security schemes) list it in place,
- any other section using it (a response, a request body...) is replaced by an inline "Broken reference" error, the rest
  of the page stays readable.

An unexpected error shows the error page of the current page instead of a blank screen, navigating elsewhere recovers.

# AsyncAPI support map

An [AsyncAPI 3](https://www.asyncapi.com/docs/reference/specification/v3.0.0) document is loaded from `asyncApiUrl`
(`async-api-url`), or through "Import file": the document kind is detected from its `asyncapi` / `openapi` field.
AsyncAPI 2.x documents are rejected, their structure (publish/subscribe) differs. Rendering is read-only.

When both URLs are given, a document that fails to load does not hide the other one: the error is shown above the
documentation, with a "Retry" button. "Import file" replaces the whole documentation, select an OpenAPI and an
AsyncAPI file together to view both side by side.

## Document structure

| Field                          | Support | Notes                                                                       |
| ------------------------------ | ------- | --------------------------------------------------------------------------- |
| `asyncapi`                     | Full    | 3.x only                                                                    |
| `info`                         | Full    | Title, version, description (markdown), contact, license, external docs     |
| `defaultContentType`           | Full    | Used when a message declares no `contentType`                               |
| `servers`                      | Full    | `protocol://host/pathname`, description, security schemes, on the home page |
| `servers[].variables`          | None    | Displayed unresolved in the URL                                             |
| `channels` / `operations`      | Full    | See below                                                                   |
| `components.schemas`           | Full    | Listed in the "Schemas" sidebar section, see [Schemas of both documents](#schemas-of-both-documents) |
| `components.securitySchemes`   | Full    | Every AsyncAPI scheme type is described, nothing is executed                |
| `bindings` / `traits`          | None    | Ignored                                                                     |
| `$ref`                         | Full    | Local and [external references](#external-references), broken ones are handled as for OpenAPI, see [Broken references](#broken-references) |

## Channels, operations & messages

| Field                               | Support | Notes                                                                    |
| ----------------------------------- | ------- | ------------------------------------------------------------------------ |
| `channel.address` / `title`         | Full    | Sidebar & `/channels/:id` page                                           |
| `channel.description` / `summary`   | Full    | Description rendered as markdown                                         |
| `channel.servers`                   | Full    | Defaults to every server, server URLs include the channel address         |
| `channel.parameters`                | Full    | Enum, default, examples, location and description, also on message pages |
| `channel.messages`                  | Full    | Sidebar & `/channels/:id/messages/:key` page                             |
| `operation.action` / `channel`      | Full    | Gives the direction of the messages, see [Message direction](#message-direction) |
| `operation.messages`                | Full    | When omitted the operation applies to every message of its channel       |
| `operation.reply`                   | Full    | Listed on the message page                                               |
| `message.payload` / `headers`       | Full    | Schema tree, JSON schema compatible multi format schemas are unwrapped   |
| `message.examples`                  | Full    | First example payload, an example is generated from the schema otherwise |
| `message.correlationId`             | Full    | Location and description                                                 |
| `message.name` / `title` / `summary`| Full    | Display name is the `name`, then the `title`, then the message key       |
| Avro, RAML, Protobuf payloads       | None    | Reported as unsupported schema formats                                   |

Channels, messages and their operation ids are indexed by the sidebar filter and the search modal (`⌘K`).

## Message direction

Badges show the AsyncAPI action of the documented server, the tooltip explains it from the client side:

| Action    | Icon     | Badge     | Meaning                                              |
| --------- | -------- | --------- | ---------------------------------------------------- |
| `receive` | Upload   | `RECEIVE` | Clients send the message, the server receives it     |
| `send`    | Download | `SEND`    | The server sends the message, clients receive it     |

A message used by both kinds of operations shows both badges, a message no operation references shows `• Unknown`.
The sidebar only shows the icons, with a legend under the section title ("Received by server" / "Sent by server").

Channel and message pages are laid out like the operation pages: the description, parameters, headers and message
body in a first tab, the servers and an example message in a "Connection" tab.

## Schemas of both documents

The `components.schemas` of both documents are listed in the "Schemas" sidebar section. Each document keeps its own
routes, so that links never depend on the other document: `/schemas/:name` for OpenAPI, `/asyncapi/schemas/:name` for
AsyncAPI.

- A name declared by both documents with the same content (key order ignored), including every schema it references
  recursively, is listed once and reachable from both routes.
- A name declared by both documents with different contents is listed twice, each entry labelled with its sidebar
  section (`REST`, `WebSocket`...).

Each schema page lists the REST operations and AsyncAPI messages using it, directly or through other schemas.

## External references

External references of the AsyncAPI document (`{"$ref": "doc.json#/components/schemas/Pet"}`, `common.json#/$defs/Error`,
`https://schemas.example.com/pet.json`) are resolved against the URL of the document containing them:

- a reference to the OpenAPI document loaded alongside (same URL, queries ignored; same file name for imported files)
  uses it, it is never fetched again,
- other documents are fetched once each, from the origins of the spec URLs (with the credentials of
  `specRequiredSecurity`) and the hosts of `externalRefAllowedHosts` (without credentials) only; references inside
  them are resolved the same way,
- referenced schemas (`components.schemas.<name>`, `$defs.<name>`, `definitions.<name>`, or a whole JSON schema file
  named after it) are listed in the "Schemas" section like local ones. The OpenAPI ones are listed once with both
  usages; a name already declared with another content gets a suffix: `Pet (OpenAPI)`, `Error (common.json)`,
- documents that cannot be fetched (hosts not allowed, failed requests, responses which are not JSON or YAML documents)
  are reported above the documentation, their references render as broken references. Pages wait for the fetched
  documents before rendering.

# Contributing

Feel free to submit issues or pull requests for any improvements or bug fixes.

## Installation

To install the necessary dependencies, run:

```bash
yarn
```

## Running the Application

To start the development server, run:

```bash
yarn dev
```

This will start the application and you can view it in your browser.
The documents loaded by the dev app can be picked with the `spec` and `asyncapi` query parameters, eg. the bundled
examples: `http://localhost:5173/?spec=/src/examples/petstore.yaml&asyncapi=/src/examples/petstore-events.yaml`.

## Quality checks

```bash
yarn lint       # ESLint
yarn typecheck  # TypeScript, no emit
yarn test       # Vitest unit tests
yarn verify     # all of the above
```

The same checks run on every push and pull request through GitHub Actions.

# License

This project is licensed under the MIT License.
