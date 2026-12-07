import { BrokenRefText } from "@/components/BrokenRefText";
import { MarkdownWithUrl } from "@/components/MarkdownWithUrl";
import { AsyncAPIChannelObject, AsyncAPIObject, AsyncAPIParameterObject } from "@/lib/asyncapi_types";
import { ResolveRef } from "@/lib/ref";
import { Table, Tag, Typography } from "antd";
import { useMemo } from "react";

type ChannelParametersProps = {
  spec: AsyncAPIObject;
  channel: AsyncAPIChannelObject;
};

// Parameters of a channel address (`/rooms/{roomId}`), shown on the channel and message pages
export function ChannelParameters({ spec, channel }: ChannelParametersProps) {
  const parameters = useMemo(
    () => Object.entries(channel.parameters ?? {}).map(([name, parameter]) => ({
      key: name,
      name,
      ...ResolveRef<AsyncAPIParameterObject>(parameter, spec),
    })),
    [channel, spec]
  );
  if (parameters.length === 0) return null;

  return (<Table
    size="small"
    pagination={false}
    rootClassName="overflow-x-auto"
    dataSource={parameters}
    columns={[
      {
        key: "name", title: "Parameter", render: (_, { name, value, error }) => (<>
          <Typography.Text code>{name}</Typography.Text>
          {error && <div><BrokenRefText error={error} /></div>}
          {value?.description && <div className="pl-2"><small><MarkdownWithUrl>{value.description}</MarkdownWithUrl></small></div>}
        </>),
      },
      {
        key: "values", title: "Values", render: (_, { value }) => value && (<>
          {value.enum && <div className="flex flex-wrap gap-1">{value.enum.map((item) => <Tag key={item} className="m-0">{item}</Tag>)}</div>}
          {value.default && <small className="opacity-70">Default: {value.default}</small>}
          {value.examples && <small className="opacity-70 block">Examples: {value.examples.join(", ")}</small>}
        </>),
      },
      {
        key: "location", title: "Location",
        render: (_, { value }) => value?.location && <Typography.Text code className="text-xs">{value.location}</Typography.Text>,
      },
    ]}
  />);
}
