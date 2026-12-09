import rocketLogo from "@/assets/rocket-doc.png";
import { Channel } from "@/components/AsyncAPI/Channel";
import { Message } from "@/components/AsyncAPI/Message";
import { Error as ErrorElement, RouteBoundary } from "@/components/Error/Error";
import { Home } from "@/components/Home/Home";
import Navbar from "@/components/Navbar/Navbar";
import { Operation } from "@/components/Operation/Operation";
import { SchemaPage } from "@/components/Schema/Schema";
import SearchModal from "@/components/SearchModal/SearchModal";
import { Security, securityRoute } from "@/components/Security/Security";
import SecurityRequirement from "@/components/SecurityRequirement/SecurityRequirement";
import '@/index.css';
import { AppConfig, DefaultConfig, Extensions, UserConfig } from "@/lib/config";
import { AsyncAPIObject } from "@/lib/asyncapi_types";
import { ConfigContext, ExtensionsContext, ModalContext, SpecContext, UserConfigContext } from "@/lib/context";
import { DocumentLocations, ExternalDocumentFetcher, ExternalDocuments, ExternalRefAllowList, FetchExternalDocuments, HasExternalRefs, ResolveExternalRefs } from "@/lib/external_refs";
import { useIsMobile } from "@/lib/hooks/media";
import usePersistentState from "@/lib/hooks/persistant";
import { specificationCredentialsDefaultSchemeName } from "@/lib/local_storage";
import { MergeSchemas } from "@/lib/schemas";
import { DocumentTitle, ParsedSpec } from "@/lib/spec_parsing";
import { IconMenu2 } from "@tabler/icons-react";
import { Alert, Button, ConfigProvider as AntdConfigProvider, Drawer, Spin, Splitter, theme } from "antd";
import { OpenAPIObject, SecuritySchemeObject } from "openapi3-ts/oas31";
import { ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import {
  BrowserRouter,
  HashRouter,
  Route,
  Routes,
} from "react-router-dom";
import { useSpecUrlWithSecurity } from "./spec";

export type AppProps = {
  config?: AppConfig;
  logo?: string;
  specUrl?: string;
  // URL of an AsyncAPI 3 document, rendered alongside (or instead of) the OpenAPI one
  asyncApiUrl?: string;
  specRequiredSecurity?: SecuritySchemeObject;
  specRequiredSecurityScopes?: string[];
  externalRefAllowedHosts?: string[];
  showFileImport?: boolean;
  extensions?: Extensions;
};

export default function RocketDoc({ logo, config, extensions, showFileImport, specUrl, asyncApiUrl, specRequiredSecurity, specRequiredSecurityScopes, externalRefAllowedHosts }: AppProps) {
  const [spec, setSpec] = useState<OpenAPIObject | null>(null);
  const [asyncSpec, setAsyncSpec] = useState<AsyncAPIObject | null>(null);
  const [locations, setLocations] = useState<DocumentLocations>({});
  const [external, setExternal] = useState<ExternalState>(noExternalDocuments);
  const [modalOpen, setModalOpen] = useState(false);
  const [userConfig, setUserConfig] = usePersistentState<UserConfig>("userConfig", { darkMode: false });
  const [navbarSize, setNavbarSize] = usePersistentState("navbarSize", 0.21111);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isMobile = useIsMobile();

  useBodyDarkClass(userConfig)

  const loadSpec = useCallback((parsed: ParsedSpec) => {
    if (parsed.kind === "asyncapi") setAsyncSpec(parsed.spec);
    else setSpec(parsed.spec);
    setLocations((current) => ({ ...current, [parsed.kind]: parsed.location }));
  }, []);
  const resolvedAsyncSpec = useMemo(
    () => ResolveExternalRefs(asyncSpec, spec, locations, external.documents),
    [asyncSpec, spec, locations, external]
  );
  const schemas = useMemo(() => MergeSchemas(spec, resolvedAsyncSpec), [spec, resolvedAsyncSpec]);
  const specUrls = useMemo(() => [specUrl, asyncApiUrl], [specUrl, asyncApiUrl]);
  const hasSpec = !!spec || !!asyncSpec;

  const { savedCreds, setSavedCreds, specError, clearSpecError, reloadSpec, loadingSpec, authInfos } = useSpecUrlWithSecurity(specUrls, loadSpec, specRequiredSecurity)

  const allowedHosts = externalRefAllowedHosts?.join(",");
  useEffect(() => {
    setExternal(noExternalDocuments);
    if (!asyncSpec) return;

    let cancelled = false;
    const urls = specUrls.filter((url): url is string => !!url);
    const isAllowed = ExternalRefAllowList(urls, allowedHosts?.split(","), window.location.href);
    const fetchDocument = ExternalDocumentFetcher(authInfos, isAllowed, ExternalRefAllowList(urls, [], window.location.href));
    FetchExternalDocuments(asyncSpec, locations, fetchDocument, isAllowed).then(({ documents, errors }) => {
      if (!cancelled) setExternal({
        documents,
        error: errors.length ? `Could not load the referenced documents ${errors.join(", ")}` : "",
        asyncSpec,
        locations,
      });
    });
    return () => { cancelled = true };
  }, [asyncSpec, locations, authInfos, specUrls, allowedHosts]);
  const loadError = [specError, external.error].filter(Boolean).join(". ");
  const loadingExternal = !!asyncSpec && HasExternalRefs(asyncSpec)
    && (external.asyncSpec !== asyncSpec || external.locations !== locations);

  // Imported files replace every loaded document, documents from different sources are never mixed
  const replaceSpecs = (documents: ParsedSpec[]) => {
    const openapi = documents.find((parsed) => parsed.kind === "openapi");
    const asyncapi = documents.find((parsed) => parsed.kind === "asyncapi");
    setSpec(openapi?.spec as OpenAPIObject | undefined ?? null);
    setAsyncSpec(asyncapi?.spec as AsyncAPIObject | undefined ?? null);
    setLocations({ openapi: openapi?.location, asyncapi: asyncapi?.location });
    clearSpecError();
  };

  const appConfig = { ...DefaultConfig, ...config }
  const Router = appConfig.routerType === "browser" ? BrowserRouter : HashRouter

  const navbar = (
    <Navbar
      logo={logo ?? rocketLogo}
      showSpecFileLoader={showFileImport ?? true}
      showClearSpec={hasSpec && !!(specUrl || asyncApiUrl) && !!specRequiredSecurity}
      defaultTitle={appConfig.defaultTitle}
      onNavigate={() => setDrawerOpen(false)}
    />
  );

  const content = (
    <>
      {!hasSpec && <SpecPlaceholder
        loading={loadingSpec}
        error={specError}
        onLoad={reloadSpec}
        securityRequirement={specRequiredSecurity && <SecurityRequirement
          requirement={{ [specificationCredentialsDefaultSchemeName]: specRequiredSecurityScopes ?? [] }}
          savedCreds={savedCreds}
          setSavedCreds={setSavedCreds}
          schemes={{ [specificationCredentialsDefaultSchemeName]: specRequiredSecurity }}
          typeAsName
        />}
      />}
      {hasSpec && loadError && <Alert
        className="m-2"
        type="warning"
        showIcon
        closable
        message="Part of the documentation could not be loaded"
        description={loadError}
        action={<Button size="small" onClick={reloadSpec} loading={loadingSpec}>Retry</Button>}
      />}
      {hasSpec && loadingExternal && <div className="flex justify-center p-8"><Spin tip="Loading the referenced documents"><div className="p-8" /></Spin></div>}
      {hasSpec && !loadingExternal && <RouteBoundary><Routes>
        <Route path="*" element={<ErrorElement title="Not Found" message="The page you are looking for does not exist, or not for this spec" />} />
        <Route index element={<Home />} />
        <Route path="/operations/:method/:path" element={<Operation kind="path" />} />
        <Route path="/webhooks/:method/:path" element={<Operation kind="webhook" />} />
        <Route path="/channels/:channelId" element={<Channel />} />
        <Route path="/channels/:channelId/messages/:messageKey" element={<Message />} />
        <Route path={securityRoute} element={<Security />} />
        <Route path="/schemas/:name" element={<SchemaPage source="openapi" />} />
        <Route path="/asyncapi/schemas/:name" element={<SchemaPage source="asyncapi" />} />
      </Routes></RouteBoundary>}
    </>
  );

  return (
    <ModalContext.Provider value={{ isOpen: modalOpen, setIsOpen: setModalOpen }}>
      <SpecContext.Provider value={{ spec, setSpec, asyncSpec: resolvedAsyncSpec, setAsyncSpec, replaceSpecs, schemas }}>
        <UserConfigContext.Provider value={{ config: userConfig, setConfig: setUserConfig }}>
          <ConfigContext.Provider value={appConfig}>
            <ExtensionsContext.Provider value={extensions ?? {}}>
              <AntdConfigProvider theme={{
                algorithm: userConfig.darkMode ? theme.darkAlgorithm : theme.defaultAlgorithm,
                token: { borderRadius: 8, fontSize: 14 },
              }}>
                <Router>
                  <SearchModal />
                  {isMobile ? <div className="h-screen flex flex-col">
                    <div className="rd-sidebar flex items-center gap-2 px-2 py-1">
                      <Button
                        type="text"
                        aria-label="Open navigation"
                        icon={<IconMenu2 />}
                        onClick={() => setDrawerOpen(true)}
                        style={{ color: 'var(--rd-sidebar-fg)' }}
                      />
                      <span className="truncate">{DocumentTitle(spec, asyncSpec) ?? appConfig.defaultTitle}</span>
                    </div>
                    <Drawer
                      open={drawerOpen}
                      onClose={() => setDrawerOpen(false)}
                      placement="left"
                      width="85vw"
                      closable={false}
                      styles={{ body: { padding: 0, background: 'var(--rd-sidebar-bg)' } }}
                    >
                      {navbar}
                    </Drawer>
                    <div className="flex-1 overflow-y-auto rd-scroll px-1">{content}</div>
                  </div> : <Splitter onResizeEnd={(sizes) => setNavbarSize(sizes[0] / window.innerWidth)}>
                    <Splitter.Panel collapsible defaultSize={`${Math.round(100 * navbarSize)}%`} max='50%' min='10%' style={{ padding: 0 }}>
                      {navbar}
                    </Splitter.Panel>
                    <Splitter.Panel className="h-screen overflow-y-auto rd-scroll ml-2">
                      {content}
                    </Splitter.Panel>
                  </Splitter>}
                </Router>
              </AntdConfigProvider>
            </ExtensionsContext.Provider>
          </ConfigContext.Provider>
        </UserConfigContext.Provider>
      </SpecContext.Provider>
    </ModalContext.Provider >
  )
}

type SpecPlaceholderProps = {
  loading: boolean;
  error?: string;
  onLoad: () => void;
  securityRequirement?: ReactNode;
}

// Shown until a spec is available, either loading, asking for credentials or reporting an error
function SpecPlaceholder({ loading, error, onLoad, securityRequirement }: SpecPlaceholderProps) {
  if (loading) {
    return (<div className="flex justify-center items-center flex-col min-h-screen gap-3">
      <Spin size="large" />
      <h2 className="text-xl">Loading specification...</h2>
    </div>)
  }

  return (
    <div className="flex justify-center items-center flex-col min-h-screen gap-3 p-4">
      {securityRequirement && <div className="w-full max-w-lg">
        <h1 className="text-xl mb-2 text-center">Credentials are required to access the specification</h1>
        {securityRequirement}
      </div>}
      {error && <Alert className="w-full max-w-lg" type="error" showIcon message="Could not load the specification" description={error} />}
      <Button type="primary" onClick={onLoad}>Load specification</Button>
    </div>
  )
}

type ExternalState = { documents: ExternalDocuments; error: string; asyncSpec?: AsyncAPIObject; locations?: DocumentLocations };

const noExternalDocuments: ExternalState = { documents: new Map(), error: "" };

function useBodyDarkClass(cfg: UserConfig) {
  useEffect(() => {
    if (cfg?.darkMode) {
      document.body.classList.add('dark');
    } else {
      document.body.classList.remove('dark');
    }
  }, [cfg.darkMode]);
}
