import { SpecContext } from "@/lib/context";
import { ParsedSpec, ParseSpecDocument } from "@/lib/spec_parsing";
import { IconFileArrowLeft } from "@tabler/icons-react";
import { Tooltip } from "antd";
import { useContext, useState } from "react";

const acceptedExtensions = ['.json', '.yaml', '.yml'];

async function parseFile(file: File): Promise<ParsedSpec> {
  if (!acceptedExtensions.some((extension) => file.name.toLowerCase().endsWith(extension))) {
    throw new Error(`Unsupported file format: ${file.name}`);
  }
  try {
    return { ...ParseSpecDocument(await file.text(), file.name), location: file.name };
  } catch (e) {
    throw new Error(`Could not parse ${file.name}: ${e instanceof Error ? e.message : e}`);
  }
}

// Imports one OpenAPI and/or one AsyncAPI file: the imported files replace the whole documentation,
// select both files at once to view them side by side
export function FileLoader() {
  const { replaceSpecs } = useContext(SpecContext);
  const [error, setError] = useState<string | null>(null);

  const loadFiles = async (files: File[]) => {
    try {
      const documents = await Promise.all(files.map(parseFile));
      const kinds = documents.map(({ kind }) => kind);
      if (new Set(kinds).size !== kinds.length) {
        throw new Error("Select at most one OpenAPI and one AsyncAPI file");
      }
      replaceSpecs(documents);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : `${e}`);
    }
  };

  return (<>
    <Tooltip title="Replaces the current documentation. Select an OpenAPI and an AsyncAPI file together to view both." placement="right">
      <label className='cursor-pointer rounded-md px-3 py-2 mx-2 flex items-center gap-2 text-sm transition-colors hover:bg-black/5 dark:hover:bg-white/10'>
        <IconFileArrowLeft className='flex-shrink-0' size={20} />
        <span className='whitespace-nowrap'>Import file</span>
        <input
          className='hidden'
          type="file"
          multiple
          accept={acceptedExtensions.join(',')}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length) loadFiles(files);
            e.target.value = ""; // Importing the same file again must trigger a change
          }}
        />
      </label>
    </Tooltip>
    {error && <p className='mx-4 text-xs text-red-500'>{error}</p>}
  </>);
}
