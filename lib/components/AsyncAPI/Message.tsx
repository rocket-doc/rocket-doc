import { DirectionBadges } from "@/components/AsyncAPI/Direction";
import { ServersList } from "@/components/AsyncAPI/Servers";
import { CodeViewer } from "@/components/Code/Viewer";
import { Error } from "@/components/Error/Error";
import { MarkdownWithUrl } from "@/components/MarkdownWithUrl";
import { Schema } from "@/components/Schema/Schema";
import {
  AsyncMessageEntry,
  ChannelRoute,
  ChannelServers,
  Directions,
  FindChannel,
  MessageRoute,
  MessageSchema,
  ReplyMessages,
} from "@/lib/asyncapi";
import { AsyncAPICorrelationIdObject, AsyncAPIObject } from "@/lib/asyncapi_types";
import { SpecContext } from "@/lib/context";
import { GenerateExampleStringForSchema } from "@/lib/example";
import { useMessageFromRouter } from "@/lib/hooks/router";
import { Language } from "@/lib/language";
import { MediaTypeToLanguage } from "@/lib/media_type";
import { GetRef } from "@/lib/ref";
import { IconExternalLink } from "@tabler/icons-react";
import { Alert, Tag, Typography } from "antd";
import { stringify as stringifyYAML } from 'yaml';
import { useContext, useMemo } from "react";
import { Link } from "react-router-dom";

// Message page: everything a client needs to exchange the message, the servers & security of its channel
// and an example payload (which a future websocket "Try it" could reuse)
export function Message() {
  const { asyncSpec } = useContext(SpecContext);
  const entry = useMessageFromRouter();

  if (!asyncSpec) return <Error title="AsyncAPI spec not loaded yet" />;
  if (!entry) return <Error title="Message not found in current spec" />;
  return <MessageDetails entry={entry} spec={asyncSpec} />
}

type MessageDetailsProps = {
  entry: AsyncMessageEntry;
  spec: AsyncAPIObject;
};

function MessageDetails({ entry, spec }: MessageDetailsProps) {
  const { message } = entry;
  const channel = useMemo(() => FindChannel(spec, entry.channelId), [spec, entry]);
  const servers = useMemo(() => ChannelServers(spec, channel?.channel), [spec, channel]);
  const contentType = message.contentType ?? spec.defaultContentType;
  const payload = useMemo(() => MessageSchema(message.payload, spec), [message, spec]);
  const headers = useMemo(() => MessageSchema(message.headers, spec), [message, spec]);
  const correlationId = useMemo(
    () => message.correlationId && GetRef<AsyncAPICorrelationIdObject>(message.correlationId, spec)[0],
    [message, spec]
  );
  const replies = useMemo(
    () => entry.operations.flatMap(({ id, operation }) => {
      const messages = ReplyMessages(spec, operation);
      return messages.length ? [{ id, messages }] : [];
    }),
    [entry, spec]
  );
  const externalDocs = message.externalDocs && GetRef(message.externalDocs, spec)[0];
  const tags = (message.tags ?? []).map((tag) => GetRef(tag, spec)[0]);

  return (
    <div className="m-2 max-w-5xl flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <DirectionBadges actions={entry.actions} className="!text-sm" />
          <h1 className="text-2xl font-semibold break-all font-mono m-0">{entry.name}</h1>
          {message.title && message.title !== entry.name && <span className="text-lg opacity-80">{message.title}</span>}
          {message.deprecated && <Tag color="red">Deprecated</Tag>}
        </div>
        {message.summary && <MarkdownWithUrl className="text-lg opacity-80">{message.summary}</MarkdownWithUrl>}
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>
            Channel <Link to={ChannelRoute(entry.channelId)}>{channel?.title ?? entry.channelId}</Link>
            {channel?.address && <Typography.Text code className="ml-1">{channel.address}</Typography.Text>}
          </span>
          <Typography.Text code copyable={{ text: entry.key }} className="text-xs">{entry.key}</Typography.Text>
          {contentType && <Tag className="m-0">{contentType}</Tag>}
          {tags.map((tag) => <Tag key={tag.name} className="m-0">{tag.name}</Tag>)}
          {externalDocs?.url && (
            <a href={externalDocs.url} target="_blank" rel="noreferrer" className="text-xs inline-flex items-center gap-1">
              {externalDocs.description ?? "External documentation"}<IconExternalLink size={14} />
            </a>
          )}
        </div>
      </div>

      {entry.actions.length > 0 && <Alert
        type="info"
        showIcon
        message={entry.actions.map((action) => `${Directions[action].arrow} ${Directions[action].description}.`).join(" ")}
        description={entry.operations.length > 0 && <span className="text-xs">
          Operations: {entry.operations.map(({ id }) => <Typography.Text key={id} code className="text-xs">{id}</Typography.Text>)}
        </span>}
      />}

      {message.description && <MarkdownWithUrl>{message.description}</MarkdownWithUrl>}

      {correlationId && <div>
        <h2 className="text-xl">Correlation ID</h2>
        <Typography.Text code copyable>{correlationId.location}</Typography.Text>
        {correlationId.description && <MarkdownWithUrl className="text-sm opacity-80">{correlationId.description}</MarkdownWithUrl>}
      </div>}

      {replies.length > 0 && <div>
        <h2 className="text-xl">Replies</h2>
        <ul className="list-disc pl-5">
          {replies.map(({ id, messages }) => <li key={id}>
            <Typography.Text code className="text-xs">{id}</Typography.Text> expects{" "}
            {messages.map((reply, i) => <span key={reply.id}>
              {i > 0 && ", "}
              <Link to={MessageRoute(reply.channelId, reply.key)} className="font-mono">{reply.name}</Link>
            </span>)}
          </li>)}
        </ul>
      </div>}

      {(headers.schema || headers.unsupportedFormat) && <div>
        <h2 className="text-xl">Headers</h2>
        <MessageSchemaView spec={spec} value={headers} />
      </div>}

      <div>
        <h2 className="text-xl">Payload</h2>
        <MessageSchemaView spec={spec} value={payload} />
      </div>

      {payload.schema && <div>
        <h2 className="text-xl">Example</h2>
        <MessageExample entry={entry} spec={spec} contentType={contentType} />
      </div>}

      <div>
        <h2 className="text-xl">Connection</h2>
        <ServersList spec={spec} servers={servers} address={channel?.address} />
      </div>
    </div>
  )
}

function MessageSchemaView({ spec, value }: { spec: AsyncAPIObject; value: MessageSchema }) {
  if (value.unsupportedFormat) {
    return <Alert type="warning" showIcon message={`Schema format ${value.unsupportedFormat} is not supported yet`} />;
  }
  if (!value.schema) return <p className="opacity-70">No payload.</p>;
  return <Schema schema={value.schema} spec={spec} />;
}

type MessageExampleProps = {
  entry: AsyncMessageEntry;
  spec: AsyncAPIObject;
  contentType?: string;
};

// The first example declared by the message is used, an example is generated from the payload schema otherwise
function MessageExample({ entry, spec, contentType }: MessageExampleProps) {
  const language = MediaTypeToLanguage(contentType) === Language.YAML ? Language.YAML : Language.JSON;
  const example = useMemo(() => {
    const declared = entry.message.examples?.find((example) => example.payload !== undefined);
    if (declared) {
      return language === Language.YAML
        ? stringifyYAML(declared.payload, { indent: 2 })
        : JSON.stringify(declared.payload, null, 2);
    }
    try {
      return GenerateExampleStringForSchema(MessageSchema(entry.message.payload, spec).schema, spec, language);
    } catch {
      return ""; // Broken references, the schema view reports them
    }
  }, [entry, spec, language]);

  if (!example) return null;
  return <div className="max-h-[50vh] overflow-y-auto rd-scroll"><CodeViewer code={example} language={language} /></div>;
}
