export function sharedDubHash(dubId: string): string {
  return `#share?dub=${encodeURIComponent(dubId)}`;
}

export function externalDubUrl(dubId: string): string {
  return `${window.location.origin}/${sharedDubHash(dubId)}`;
}

export function signInForDubHash(dubId: string): string {
  return `#sign-in?dub=${encodeURIComponent(dubId)}`;
}

export function sharedDubIdFromHash(hash: string): string | null {
  if (hash.split("?")[0] !== "#share") return null;
  return new URLSearchParams(hash.split("?")[1]).get("dub") ?? "";
}

export function sharedReleaseReturnHash(hash: string): string | null {
  if (hash.split("?")[0] !== "#sign-in") return null;
  const query = new URLSearchParams(hash.split("?")[1]);
  const packId = query.get("pack");
  if (packId) return `#pack?id=${encodeURIComponent(packId)}`;
  const dubId = query.get("dub");
  return dubId ? sharedDubHash(dubId) : null;
}

export function returnToSharedDub(): void {
  const destination = sharedReleaseReturnHash(window.location.hash);
  if (destination) window.location.hash = destination;
}
