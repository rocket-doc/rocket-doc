import { ColoredType } from "@/components/Schema/ColoredType";
import { BrokenRefError } from "@/lib/ref";
import { BrokenRefType } from "@/lib/types";

// Inline marker of a broken reference, styled like a broken schema type
export function BrokenRefText({ error }: { error: BrokenRefError }) {
  return <ColoredType type={`broken reference [${error.ref}]`} rootType={BrokenRefType} className="text-sm" />;
}
