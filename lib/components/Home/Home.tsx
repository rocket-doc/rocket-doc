import { AsyncHome } from "@/components/AsyncAPI/AsyncHome";
import { securityRoute } from "@/components/Security/Security";
import { CountMessages, ExtractChannels } from "@/lib/asyncapi";
import { SpecContext } from "@/lib/context";
import { ExtractOperations, ExtractWebhooks, FlattenOperations } from "@/lib/operations";
import { InfoFields, InfoHeader } from "@/components/Home/InfoHeader";
import { ServerList } from "@/components/Servers/ServerList";
import { IconKey } from "@tabler/icons-react";
import { Card, Divider, Statistic } from "antd";
import { OpenAPIObject } from "openapi3-ts/oas31";
import { ReactNode, useContext, useMemo } from "react";
import { Link } from "react-router-dom";

export function Home() {
  const { spec, asyncSpec, schemas } = useContext(SpecContext);

  const stats = useMemo(() => {
    const channels = ExtractChannels(asyncSpec);
    return {
      operations: FlattenOperations(ExtractOperations(spec)).length,
      webhooks: FlattenOperations(ExtractWebhooks(spec)).length,
      channels: channels.length,
      messages: CountMessages(channels),
      schemas: schemas.length,
    };
  }, [spec, asyncSpec, schemas]);

  if (!spec && !asyncSpec) {
    return (
      <div className="flex justify-center items-center h-screen">
        <div className="text-center">
          <h1 className="text-2xl font-semibold">Welcome to Rocket Doc!</h1>
          <p className="opacity-70">Load an OpenAPI 3.1 or AsyncAPI 3 specification to get started</p>
        </div>
      </div>);
  }

  const statCards = (
    <div className="flex flex-wrap gap-2">
      {spec && <Card size="small" className="min-w-32"><Statistic title="Operations" value={stats.operations} /></Card>}
      {stats.webhooks > 0 && <Card size="small" className="min-w-32"><Statistic title="Webhooks" value={stats.webhooks} /></Card>}
      {asyncSpec && <Card size="small" className="min-w-32"><Statistic title="Channels" value={stats.channels} /></Card>}
      {asyncSpec && <Card size="small" className="min-w-32"><Statistic title="Messages" value={stats.messages} /></Card>}
      <Card size="small" className="min-w-32"><Statistic title="Schemas" value={stats.schemas} /></Card>
      {spec && <Link to={securityRoute} className="min-w-32">
        <Card size="small" className="h-full hover:opacity-80 transition-opacity">
          <div className="flex items-center gap-2"><IconKey size={18} /> Security keys</div>
          <small className="opacity-70">Manage stored credentials</small>
        </Card>
      </Link>}
    </div>
  );

  if (!spec) {
    return (
      <div className="m-2 max-w-4xl flex flex-col gap-3">
        <AsyncHome spec={asyncSpec!} main stats={statCards} />
      </div>
    );
  }

  return (
    <div className="m-2 max-w-4xl flex flex-col gap-3">
      <OpenAPIHome spec={spec} statCards={statCards} />
      {asyncSpec && <>
        <Divider className="my-2" />
        <AsyncHome spec={asyncSpec} />
      </>}
    </div>
  );
}

function OpenAPIHome({ spec, statCards }: { spec: OpenAPIObject; statCards: ReactNode }) {
  const servers = (spec.servers ?? []).map((server) => ({ key: server.url, url: server.url, description: server.description }));
  return (
    <InfoHeader
      // `info.summary` was added by OpenAPI 3.1 and is missing from the typings
      info={spec.info as InfoFields}
      specLabel={`OpenAPI ${spec.openapi}`}
      externalDocs={spec.externalDocs}
      spec={spec}
      main
      fallbackTitle="Home"
    >
      {statCards}
      {servers.length > 0 && <div>
        <h2 className="text-lg font-semibold">Servers</h2>
        <ServerList servers={servers} />
      </div>}
    </InfoHeader>
  )
}
