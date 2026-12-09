# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

  ### Fixed

## [1.3.0] - 2026-12-09

  ### Features

  - AsyncAPI external references are resolved: the OpenAPI document loaded alongside is reused (its schemas listed
    once, with the AsyncAPI messages using them), other documents are fetched once each from the spec origins (with
    the spec credentials) and the new `externalRefAllowedHosts` / `external-ref-allowed-hosts` hosts (without) only

  ### Changed

  - Message directions are named after the AsyncAPI actions (`SEND` / `RECEIVE`, "Sent by server" / "Received by
    server"), channel and message pages are laid out like the operation pages, with a "Connection" tab
  - The `petstore-events.yaml` example references the `Pet` and `Error` schemas of `petstore.yaml`

  ### Fixed

  - A schema page defined by a broken reference shows it in place instead of the error page

## [1.2.1] - 2026-12-07

  ### Fixed

  - Updated `fast-xml-parser` to 4.5.7 and `react-router-dom` to 6.30.4 for security advisories
    (XML entity expansion and route matching DoS, open redirects)
  - Updated dev tooling with security advisories: `vitest` 3.2.7, `cross-spawn` 7.1.2
  - Normalized the `repository.url` field of `package.json`

## [1.2.0] - 2026-12-07

  ### Features

  - Added AsyncAPI 3 support: `asyncApiUrl` prop / `async-api-url` attribute, alone or alongside the OpenAPI document,
    with channel and message pages, message directions, servers & security on the home page, sidebar and search indexing
  - Added a "Schemas" sidebar section listing the OpenAPI and AsyncAPI schemas, and the operations & messages using each schema
  - "Import file" accepts AsyncAPI documents, and an OpenAPI and an AsyncAPI file together
  - A document failing to load no longer hides the other one, the error is shown with a "Retry" button

  ### Changed

  - The `fieldDetails` extension receives `fullSpec: OpenAPIObject | AsyncAPIObject`, the document declaring the schema:
    TypeScript implementations reading OpenAPI fields must narrow it first (eg. `"openapi" in fullSpec`)
  - "Import file" replaces the whole documentation, including documents loaded from URLs
  - The sidebar shows HTTP methods as colored text, without badge border nor background

  ### Fixed

  - Fixed broken `$ref` blanking the whole page: they are reported in place, see "Broken references" in README.md
  - Fixed missing React keys in the enum details table
  - Fixed the `spec-url` attribute name in README.md

## [1.1.0] - 2026-06-16

  - Major refactoring and code quality improement
  - Added standalone package
  - Added key management page in sidebar
  - Some minor UI changes

  ### Features

  - Added support for OpenAPI 3.1 webhooks, with their own sidebar section and routes
  - Added path level parameters & servers inheritance, and server variables in "Try it"
  - Added response headers rendering
  - Added a "Security keys" page sharing credential profiles with "Try it"
  - Added a standalone browser bundle embedding React (`dist/index.standalone.umd.js`)
  - Added a detailed OpenAPI support map in README.md
  - Added unit tests (Vitest) and a GitHub Actions CI running lint, typecheck, test and build
  - Updated the UI with a modern sidebar, method badges and a responsive mobile layout

  ### Fixed

  - Fixed YAML specifications loaded from a URL not being parsed
  - Fixed `$ref` resolution for JSON pointer escaping, chained and circular references

## [1.0.18] - 2026-06-16

  ### Features

  - Added support for `x-unit` custom OpenAPI field

## [1.0.17] - 2025-12-17

  ### Fixed

  - Fixed Try It "curl" command not quoted properly for use in shell
  

## [1.0.16] - 2025-11-19

  ### Features

  - Added support for api key profiles

  ### Fixed

  - Support for baseUrl ending with a slash

## [1.0.15] - 2025-06-05

  ### Features

  - Added support for markdown on parameter description

## [1.0.14] - 2025-05-14

  ### Features

  - Added support for single & multiple examples in request body

## [1.0.13] - 2025-03-13
  
  ### Fixed
  - Fixed issue with fields column layout on long field names
  - Fixed server url not set when only one is in the servers list

## [1.0.10] - 2024-12-08

  ### Features
  - Improved schema table color in dark mode
  - Changed field description location
  - Added hide/show feature on "security" inputs


## [1.0.9] - 2024-12-08
  - Create Rocket doc' app
  
  ### Fixed
  - App would reset parameters when resizing the sidebar. (Issue #1)
