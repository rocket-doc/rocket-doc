import { DirectionBadges } from "@/components/AsyncAPI/Direction";
import { MethodBadge } from "@/components/MethodBadge";
import { ChannelRoute, MessageRoute, SearchAsyncAPI } from "@/lib/asyncapi";
import { ModalContext, SpecContext } from "@/lib/context";
import { ExtractOperations, ExtractWebhooks, FlattenOperations, OperationRoute } from "@/lib/operations";
import { Empty, Input, InputRef, Modal, Tag } from "antd";
import { ReactNode, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

const maxResults = 50;

type SearchResult = {
  key: string;
  route: string;
  title: ReactNode;
  summary?: string;
};

export default function SearchModal() {
  const { spec, asyncSpec } = useContext(SpecContext);
  const [isOpen, setIsOpen] = useState(false);
  const { isOpen: isGlobalModalOpen, setIsOpen: setIsGlobalModalOpen } = useContext(ModalContext);

  const [searchValue, setSearchValue] = useState("");
  const [indexSelected, setIndexSelected] = useState(0);

  const inputElement = useRef<InputRef>(null);
  const selectedResultElement = useRef<HTMLAnchorElement>(null);

  const results = useMemo<SearchResult[]>(() => {
    if ((!spec && !asyncSpec) || !searchValue) return [];
    const asyncResults = SearchAsyncAPI(asyncSpec, searchValue);
    return [
      ...[
        ...FlattenOperations(ExtractOperations(spec, searchValue)),
        ...FlattenOperations(ExtractWebhooks(spec, searchValue)),
      ].map((operation) => ({
        key: operation.id,
        route: OperationRoute(operation),
        summary: operation.summary,
        title: <>
          <MethodBadge method={operation.method} />
          <span className="font-mono text-sm break-all">{operation.path}</span>
          {operation.kind === "webhook" && <Tag color="geekblue" className="m-0">webhook</Tag>}
        </>,
      })),
      ...asyncResults.channels.map((channel) => ({
        key: `channel:${channel.id}`,
        route: ChannelRoute(channel.id),
        summary: channel.channel.summary,
        title: <>
          <Tag color="cyan" className="m-0">channel</Tag>
          <span className="text-sm">{channel.title}</span>
          {channel.address && <span className="font-mono text-sm break-all opacity-70">{channel.address}</span>}
        </>,
      })),
      ...asyncResults.messages.map((message) => ({
        key: `message:${message.id}`,
        route: MessageRoute(message.channelId, message.key),
        summary: message.message.summary,
        title: <>
          <DirectionBadges actions={message.actions} />
          <span className="font-mono text-sm break-all">{message.name}</span>
          <Tag className="m-0">{message.channelId}</Tag>
        </>,
      })),
    ].slice(0, maxResults);
  }, [searchValue, spec, asyncSpec]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        !isGlobalModalOpen &&
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        setIsOpen(true);
        return;
      }
      if (!isOpen) return;
      if (event.key === "Enter" && selectedResultElement.current) {
        selectedResultElement.current.click();
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        setIndexSelected((index) => Math.min(index + 1, results.length - 1));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setIndexSelected((index) => Math.max(index - 1, 0));
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, results, isGlobalModalOpen]);

  useEffect(() => {
    selectedResultElement.current?.scrollIntoView({ block: "nearest" });
  }, [indexSelected, results]);

  useEffect(() => {
    setIsGlobalModalOpen(isOpen);
  }, [isOpen, setIsGlobalModalOpen]);

  useEffect(() => {
    setIndexSelected(0);
  }, [results]);

  return (
    <Modal
      afterOpenChange={() => { inputElement?.current?.focus(); inputElement?.current?.select(); }}
      open={isOpen}
      onCancel={() => setIsOpen(false)}
      cancelButtonProps={{ hidden: true }}
      okButtonProps={{ hidden: true }}
    >
      <div className="pt-3">
        <Input
          className="mt-3 w-full"
          ref={inputElement}
          placeholder={asyncSpec
            ? "Search by path, method, summary, operation id, tag, channel or message"
            : "Search by path, method, summary, operation id or tag"}
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          allowClear
          onClear={() => setSearchValue("")}
        />
        <div className="max-h-[40vh] overflow-y-auto mt-3 rd-scroll">
          {searchValue && results.length === 0 && <Empty description="Nothing found" />}
          {results.map((result, i) => (
            <Link
              key={result.key}
              to={result.route}
              className={"flex flex-col gap-0.5 p-2 rounded-md dark:hover:text-gray-400" + (i === indexSelected ? " bg-gray-200 dark:bg-gray-700" : "")}
              onClick={() => setIsOpen(false)}
              ref={i === indexSelected ? selectedResultElement : null}
              onMouseEnter={() => setIndexSelected(i)}
            >
              <span className="flex items-center gap-2">{result.title}</span>
              {result.summary && <small className="opacity-70 pl-1">{result.summary}</small>}
            </Link>
          ))}
        </div>
      </div>
    </Modal>
  );
}
