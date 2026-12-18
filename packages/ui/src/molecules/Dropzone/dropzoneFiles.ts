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
