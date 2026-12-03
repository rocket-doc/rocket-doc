import RocketDoc from '@/RocketDoc/RocketDoc'
import React from 'react'
import ReactDOM from 'react-dom/client'

// Documents can be picked with query parameters, eg. the bundled examples:
// /?spec=/src/examples/fleet-rest.openapi.yaml&asyncapi=/src/examples/fleet-websocket.asyncapi.yaml
const params = new URLSearchParams(window.location.search)
const asyncApiUrl = params.get('asyncapi') ?? undefined
const specUrl = params.get('spec') ?? (asyncApiUrl ? undefined : 'https://petstore3.swagger.io/api/v3/openapi.json')

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RocketDoc
      specUrl={specUrl}
      asyncApiUrl={asyncApiUrl}
      config={{
        defaultExpandedDepth: 2,
        routerType: "hash"
      }}
    />
  </React.StrictMode>,
)
