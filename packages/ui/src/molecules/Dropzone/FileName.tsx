import { splitFileName } from "./dropzoneFiles";

export function FileName({ name, className }: { name: string; className?: string }) {
  const { base, extension } = splitFileName(name);
  return (
    <span className={["dropzone-file-name", className].filter(Boolean).join(" ")} title={name}>
      <span className="dropzone-file-name__base">{base}</span>
      {extension && <span className="dropzone-file-name__extension">{extension}</span>}
    </span>
  );
}
