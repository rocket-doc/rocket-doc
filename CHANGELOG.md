# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

  ### Features

  - Added AsyncAPI 3 support: `asyncApiUrl` prop / `async-api-url` attribute, alone or alongside the OpenAPI document,
    with channel and message pages, message directions, servers & security on the home page, sidebar and search indexing
  - Added a "Schemas" sidebar section merging the OpenAPI and AsyncAPI schemas, and the operations & messages using each schema
  - "Import file" accepts AsyncAPI documents

  ### Fixed

  - Fixed missing React keys in the enum details table
  - Fixed the `spec-url` attribute name in README.md

## [1.1.0] - 2026-06-16

  - Major refactoring and code quality improement
  - Added standalone package
  - Added key management page in sidebar
  - Some minor UI changes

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
