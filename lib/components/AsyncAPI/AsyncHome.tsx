import { AsyncServers } from "@/components/AsyncAPI/Servers";
import { SectionBoundary } from "@/components/Error/Error";
import { InfoHeader } from "@/components/Home/InfoHeader";
import { MarkdownWithUrl } from "@/components/MarkdownWithUrl";
import { AsyncSecuritySchemeDescription, ChannelServers, ResolveAsyncSecuritySchemes } from "@/lib/asyncapi";
import { AsyncAPIObject } from "@/lib/asyncapi_types";
import { Table, Typography } from "antd";
import { ReactNode, useMemo } from "react";

type AsyncHomeProps = {
  spec: AsyncAPIObject;
  // Main section of the home page (no OpenAPI document), the title is then a page title
  main?: boolean;
  // Statistics cards, shown below the title
  stats?: ReactNode;
};

// Home page section describing the AsyncAPI document: info, servers and security schemes
export function AsyncHome({ spec, main, stats }: AsyncHomeProps) {
  const servers = useMemo(() => ChannelServers(spec), [spec]);
  const schemes = useMemo(() => ResolveAsyncSecuritySchemes(spec), [spec]);
  const SectionTitle = main ? "h2" : "h3";

  return (
    <InfoHeader
      info={spec.info}
      specLabel={`AsyncAPI ${spec.asyncapi}`}
      externalDocs={spec.info?.externalDocs}
      spec={spec}
      main={main}
      fallbackTitle="AsyncAPI"
    >
      {stats}

      {servers.length > 0 && <div>
        <SectionTitle className="text-lg font-semibold">Servers</SectionTitle>
        <SectionBoundary><AsyncServers spec={spec} servers={servers} /></SectionBoundary>
      </div>}

      {schemes.length > 0 && <div>
        <SectionTitle className="text-lg font-semibold">Security schemes</SectionTitle>
        <Table
          size="small"
          pagination={false}
          rootClassName="overflow-x-auto"
          rowKey="name"
          dataSource={schemes}
          columns={[
            {
              key: "scheme", title: "Scheme", render: (_, { name, scheme }) => (<>
                <Typography.Text code>{name}</Typography.Text>
                <div><small className="opacity-70">{AsyncSecuritySchemeDescription(scheme)}</small></div>
              </>)
            },
            { key: "description", title: "Description", render: (_, { scheme }) => scheme.description && <MarkdownWithUrl>{scheme.description}</MarkdownWithUrl> },
          ]}
        />
      </div>}
    </InfoHeader>
  );
}
