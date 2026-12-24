export function DownloadPreference({ allowed, onChange }: { allowed: boolean; onChange: (value: boolean) => void }) {
  return <div className="download-preference">
    <label><input data-review="downloads" type="checkbox" checked={allowed} onChange={(event) => onChange(event.currentTarget.checked)} /> Allow downloads</label>
    <small>{allowed ? "Listeners can download this release." : "Listeners can like this release without downloading it."}</small>
  </div>;
}
