export interface DroppedFileIssue {
  file: File;
  reason: "type" | "size" | "count";
  message: string;
}

export interface DropzoneFileRules {
  accept?: string[];
  maxFiles?: number;
  maxSizeBytes?: number;
  multiple?: boolean;
}

export const AUDIO_FILE_EXTENSIONS = [".wav", ".mp3", ".ogg", ".m4a", ".aac", ".flac", ".webm"];
export const IMAGE_FILE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];
export const AUDIO_ACCEPT = "audio/*,.wav,.mp3,.ogg,.m4a,.aac,.flac,.webm";
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
export const MAX_AUDIO_BYTES = 100 * 1024 * 1024;
export const MAX_ARTWORK_BYTES = 10 * 1024 * 1024;

export function fileMatchesAccept(file: File, accept: string[] = []): boolean {
  if (!accept.length) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return accept.some((rule) => {
    const value = rule.trim().toLowerCase();
    if (!value) return false;
    if (value.startsWith(".")) return name.endsWith(value);
    if (value.endsWith("/*")) return type.startsWith(value.slice(0, -1));
    return type === value;
  });
}

export function partitionDroppedFiles(files: File[], rules: DropzoneFileRules = {}): {
  accepted: File[];
  issues: DroppedFileIssue[];
} {
  const accept = rules.accept ?? [];
  const multiple = rules.multiple ?? true;
  const limit = multiple ? (rules.maxFiles ?? Number.POSITIVE_INFINITY) : 1;
  const accepted: File[] = [];
  const issues: DroppedFileIssue[] = [];
  for (const file of files) {
    if (!fileMatchesAccept(file, accept)) {
      issues.push({ file, reason: "type", message: `"${file.name}" is not a supported file type.` });
    } else if (rules.maxSizeBytes !== undefined && file.size > rules.maxSizeBytes) {
      issues.push({ file, reason: "size", message: `"${file.name}" is larger than the size limit for this upload.` });
    } else if (accepted.length >= limit) {
      issues.push({ file, reason: "count", message: `"${file.name}" was not added because the file limit was reached.` });
    } else {
      accepted.push(file);
    }
  }
  return { accepted, issues };
}

export function assignFileToInput(input: HTMLInputElement | null, file: File): boolean {
  if (!input) return false;
  try {
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    return input.files.length > 0;
  } catch {
    return false;
  }
}

export function splitFileName(name: string): { base: string; extension: string } {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return { base: name, extension: "" };
  return { base: name.slice(0, dot), extension: name.slice(dot) };
}

export function formatFileSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const MIME_EXTENSION_LABELS: Record<string, string> = {
  "audio/wav": "WAV", "audio/x-wav": "WAV", "audio/mpeg": "MP3", "audio/ogg": "OGG",
  "audio/mp4": "M4A", "audio/aac": "AAC", "audio/flac": "FLAC", "audio/webm": "WebM",
  "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WebP",
};
const AUDIO_MIME_TYPES = ["audio/wav", "audio/mpeg", "audio/ogg", "audio/mp4", "audio/aac", "audio/flac", "audio/webm"];
const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const EXTENSION_LABELS: Record<string, string> = {
  ".zip": "preset ZIPs",
  ".wav": "WAV", ".mp3": "MP3", ".ogg": "OGG", ".m4a": "M4A", ".aac": "AAC", ".flac": "FLAC", ".webm": "WebM",
  ".jpg": "JPG", ".jpeg": "JPG", ".png": "PNG", ".webp": "WebP",
};

export function describeAcceptExtensions(accept: string[] = []): string[] {
  const labels: string[] = [];
  const push = (label: string) => { if (!labels.some((current) => current.toUpperCase() === label.toUpperCase())) labels.push(label); };
  const pushRule = (value: string) => {
    if (value === "audio/*") { for (const mime of AUDIO_MIME_TYPES) push(MIME_EXTENSION_LABELS[mime]); return; }
    if (value === "image/*") { for (const mime of IMAGE_MIME_TYPES) push(MIME_EXTENSION_LABELS[mime]); return; }
    if (value.startsWith(".")) {
      const known = EXTENSION_LABELS[value];
      push(known ?? value.slice(1).toUpperCase());
      return;
    }
    const known = MIME_EXTENSION_LABELS[value];
    if (known) { push(known); return; }
    if (value.includes("/")) { push(value.split("/")[1].toUpperCase()); return; }
    push(value.toUpperCase());
  };
  for (const rule of accept) {
    const value = rule.trim().toLowerCase();
    if (value) pushRule(value);
  }
  return labels;
}

function joinList(labels: string[]): string {
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} or ${labels[labels.length - 1]}`;
}

export interface FileRulesDescription {
  accept?: string[];
  maxFiles?: number;
  maxSizeBytes?: number;
  totalLabel?: string;
}

export function describeFileRules(rules: FileRulesDescription): string {
  const extensions = joinList(describeAcceptExtensions(rules.accept ?? []));
  const sizeLabel = rules.maxSizeBytes === undefined ? "" : `${Math.round(rules.maxSizeBytes / (1024 * 1024))} MB`;
  const count = rules.maxFiles === undefined || rules.maxFiles <= 1 ? "" : `up to ${rules.maxFiles} files`;
  const qualifier = [count, sizeLabel ? (count ? `${sizeLabel} each` : `up to ${sizeLabel}`) : ""].filter(Boolean).join(", ");
  const tail = [qualifier, rules.totalLabel ?? ""].filter(Boolean).join(", ");
  return [extensions, tail].filter(Boolean).join(" · ");
}
