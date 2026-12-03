import { SchemaEntry, SchemaRoute } from "@/lib/schemas";
import { Collapse } from "antd";
import { NavLink } from "react-router-dom";

type SchemasSectionProps = {
  schemas: SchemaEntry[];
  open: boolean;
  setOpen: (open: boolean) => void;
};

const schemasKey = "schemas";

// Schemas of both documents, collapsed by default: large specs declare hundreds of them,
// and the collapsed content is only rendered once opened
export function SchemasSection({ schemas, open, setOpen }: SchemasSectionProps) {
  return (<Collapse
    ghost
    activeKey={open ? [schemasKey] : []}
    onChange={(keys) => setOpen(keys.includes(schemasKey))}
    items={[{
      key: schemasKey,
      label: <span className="text-xs uppercase tracking-wide opacity-60">Schemas ({schemas.length})</span>,
      children: schemas.map((schema) => (
        <NavLink key={schema.name} to={SchemaRoute(schema.name)} title={schema.name} className={
          ({ isActive }) => "block px-3 py-0.5 text-sm font-mono whitespace-nowrap overflow-hidden text-ellipsis rd-sidebar-item "
            + (isActive ? "rd-sidebar-item-active" : "")
        }>{schema.name}</NavLink>
      )),
      styles: {
        header: { color: "var(--rd-sidebar-fg)", padding: "0.75rem 0.5rem 0.25rem" },
        body: { padding: 0 },
      },
    }]}
  />)
}
