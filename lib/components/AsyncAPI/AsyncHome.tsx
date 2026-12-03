import { ServersList } from "@/components/AsyncAPI/Servers";
import { MarkdownWithUrl } from "@/components/MarkdownWithUrl";
import { AsyncSecuritySchemeDescription, ChannelServers, ResolveAsyncSecuritySchemes } from "@/lib/asyncapi";
import { AsyncAPIObject } from "@/lib/asyncapi_types";
import { GetRef } from "@/lib/ref";
import { IconExternalLink } from "@tabler/icons-react";
import { Divider, Table, Tag, Typography } from "antd";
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
  const { info } = spec;
  const externalDocs = info?.externalDocs && GetRef(info.externalDocs, spec)[0];
  const Title = main ? "h1" : "h2";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <Title className={`${main ? "text-3xl" : "text-2xl"} font-bold m-0`}>{info?.title ?? "AsyncAPI"}</Title>
        {info?.version && <Tag color="blue">v{info.version}</Tag>}
        <Tag>AsyncAPI {spec.asyncapi}</Tag>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        {info?.license?.name && (
          <span>
            License:{" "}
            {info.license.url
              ? <a href={info.license.url} target="_blank" rel="noreferrer">{info.license.name}</a>
              : info.license.name}
          </span>
        )}
        {info?.contact?.email && <span>Contact: <a href={`mailto:${info.contact.email}`}>{info.contact.name ?? info.contact.email}</a></span>}
        {info?.contact?.url && <a href={info.contact.url} target="_blank" rel="noreferrer">{info.contact.name ?? info.contact.url}</a>}
        {info?.termsOfService && <a href={info.termsOfService} target="_blank" rel="noreferrer">Terms of service</a>}
        {externalDocs?.url && (
          <a href={externalDocs.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1">
            {externalDocs.description ?? "External documentation"}<IconExternalLink size={14} />
          </a>
        )}
      </div>

      {stats}

      {servers.length > 0 && <div>
        <h3 className="text-lg font-semibold">Servers</h3>
        <ServersList spec={spec} servers={servers} />
      </div>}

      {schemes.length > 0 && <div>
        <h3 className="text-lg font-semibold">Security schemes</h3>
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

      {info?.description && <>
        <Divider className="my-1" />
        <MarkdownWithUrl>{info.description}</MarkdownWithUrl>
      </>}
    </div>
  );
}
