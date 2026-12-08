import { AuthInformations, getSavedCredential, SavedCredentials, updateAuthValueFromSchemeValue } from "@/components/SecurityRequirement/schemes";
import usePersistentState from "@/lib/hooks/persistant";
import { specificationCredentialsDefaultSchemeName, specificationCredentialsKey } from "@/lib/local_storage";
import { ParsedSpec, ParseSpecDocument } from "@/lib/spec_parsing";
import { SecuritySchemeObject } from "openapi3-ts/oas31";
import { useCallback, useEffect, useMemo, useState } from "react";

// useSpecUrlWithSecurity fetches the specification documents (OpenAPI and/or AsyncAPI) with the
// credentials required by `security`, a single set of credentials is used for every URL.
// Each loaded document is passed to `onLoaded`, whose kind is detected from its content.
export function useSpecUrlWithSecurity(
  specUrls: (string | undefined)[],
  onLoaded: (parsed: ParsedSpec) => void,
  security: SecuritySchemeObject | undefined,
) {
  const urls = useMemo(() => specUrls.filter((url): url is string => !!url), [specUrls]);
  const [specError, setError] = useState("")
  const [savedCreds, setSavedCreds] = usePersistentState<SavedCredentials>(specificationCredentialsKey, {});
  const [loadingSpec, setLoadingSpec] = useState(false);

  const authInfos = useMemo<AuthInformations>(() => {
    if (!security) {
      return {}
    }
    return updateAuthValueFromSchemeValue(
      specificationCredentialsDefaultSchemeName,
      security,
      getSavedCredential(specificationCredentialsDefaultSchemeName, security, savedCreds),
      {}
    )
  }, [security, savedCreds])

  const fetchSpec = useCallback(async (specUrl: string): Promise<ParsedSpec> => {
    const url = specUrl.startsWith('http://') || specUrl.startsWith('https://') ? new URL(specUrl) : new URL(specUrl, window.location.origin)
    // Recorded before the credentials are added, references between documents are resolved against it
    const location = url.toString()
    Object.entries(authInfos.query ?? {}).forEach(([key, value]) => url.searchParams.set(key, value))
    const headers = new Headers()
    Object.entries(authInfos.headers ?? {}).forEach(([key, value]) => headers.set(key, value))

    try {
      const response = await fetch(url.toString(), { headers, method: "GET" })
      if (!response.ok) throw new Error(`unexpected status ${response.status}`)
      return { ...ParseSpecDocument(await response.text(), response.headers.get("content-type") ?? specUrl), location }
    } catch (e) {
      // The failing document is named, as two documents may be loaded
      throw new Error(`${specUrl}: ${e instanceof Error ? e.message : e}`)
    }
  }, [authInfos])

  // Callback to fetch documentation documents, documents loaded successfully are kept even if another one fails
  const reloadSpec = useCallback(async () => {
    if (urls.length === 0) return;

    setLoadingSpec(true)
    const results = await Promise.allSettled(urls.map(fetchSpec))
    const errors: string[] = []
    results.forEach((result) => {
      if (result.status === "fulfilled") onLoaded(result.value)
      else errors.push(result.reason instanceof Error ? result.reason.message : `${result.reason}`)
    })
    setError(errors.length ? `Could not load ${errors.join(", ")}` : "")
    setLoadingSpec(false)
  }, [urls, fetchSpec, onLoaded])

  // On mount, fetch the spec if no credentials are required
  // or if credentials are required and are saved
  useEffect(() => {
    if (urls.length === 0 || (security && !getSavedCredential(specificationCredentialsDefaultSchemeName, security, savedCreds))) return
    reloadSpec()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only run on mount, reloading is user triggered afterwards
  }, [])

  const clearSpecError = useCallback(() => setError(""), [])

  return { loadingSpec, specError, clearSpecError, savedCreds, setSavedCreds, authInfos, reloadSpec }
}
