import { SchemaEntry, SchemaRoute, SchemaSource } from "@/lib/schemas";
import { Collapse } from "antd";
import { NavLink } from "react-router-dom";

type SchemasSectionProps = {
  schemas: SchemaEntry[];
  // Set when both documents are loaded: schemas declared by a single document are labelled with
  // the title of its sidebar section
  sourceLabels?: Record<SchemaSource, string>;
  open: boolean;
  setOpen: (open: boolean) => void;
};

const schemasKey = "schemas";

// Schemas of both documents, collapsed by default: large specs declare hundreds of them,
// and the collapsed content is only rendered once opened
export function SchemasSection({ schemas, sourceLabels, open, setOpen }: SchemasSectionProps) {
  return (<Collapse
    ghost
    activeKey={open ? [schemasKey] : []}
    onChange={(keys) => setOpen(keys.includes(schemasKey))}
    items={[{
      key: schemasKey,
      label: <span className="text-xs uppercase tracking-wide opacity-60">Schemas ({schemas.length})</span>,
      children: schemas.map((schema) => (
        <NavLink key={SchemaRoute(schema)} to={SchemaRoute(schema)} title={schema.name} className={
          ({ isActive }) => "flex items-center gap-1 px-3 py-0.5 text-sm rd-sidebar-item "
            + (isActive ? "rd-sidebar-item-active" : "")
        }>
          <span className="font-mono whitespace-nowrap overflow-hidden text-ellipsis">{schema.name}</span>
          {sourceLabels && schema.sources.length === 1 && <span className="rd-source-label">{sourceLabels[schema.source]}</span>}
        </NavLink>
      )),
      styles: {
        header: { color: "var(--rd-sidebar-fg)", padding: "0.75rem 0.5rem 0.25rem" },
        body: { padding: 0 },
      },
    }]}
  />)
}
