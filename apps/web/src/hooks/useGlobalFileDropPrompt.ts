import { useEffect, useRef, useState } from "react";

function hasFiles(event: DragEvent) {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

function isLocalDropTarget(target: EventTarget | null) {
  return target instanceof Element && target.closest(".dropzone") !== null;
}

/**
 * Page-wide file-drag prompt with local-dropzone priority. A drag over any
 * shared `.dropzone` keeps the global prompt hidden and routes the drop to
 * that target only; the window `drop` listener runs in the capture phase so
 * its cleanup always runs even when the local target stops propagation.
 * Local counter and prompt state reset on drop, cancellation and unmount.
 */
export function useGlobalFileDropPrompt(onGlobalDrop: (files: File[]) => void): boolean {
  const latestDrop = useRef(onGlobalDrop);
  latestDrop.current = onGlobalDrop;
  const [active, setActive] = useState(false);
  useEffect(() => {
    let depth = 0;
    let overLocal = false;
    const update = () => setActive(depth > 0 && !overLocal);
    const onEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth += 1;
      overLocal = isLocalDropTarget(event.target);
      update();
    };
    const onLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      if (!event.relatedTarget) {
        depth = 0;
        overLocal = false;
        setActive(false);
        return;
      }
      depth = Math.max(0, depth - 1);
      update();
    };
    const onOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      const local = isLocalDropTarget(event.target);
      if (depth === 0 || local !== overLocal) {
        depth = Math.max(1, depth);
        overLocal = local;
        update();
      }
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      const local = isLocalDropTarget(event.target);
      depth = 0;
      overLocal = false;
      setActive(false);
      if (local) return;
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (files.length) latestDrop.current(files);
    };
    const onEnd = (event: DragEvent) => {
      depth = 0;
      overLocal = false;
      setActive(false);
    };
    window.addEventListener("dragenter", onEnter, true);
    window.addEventListener("dragleave", onLeave, true);
    window.addEventListener("dragover", onOver, true);
    window.addEventListener("drop", onDrop, true);
    window.addEventListener("dragend", onEnd);
    return () => {
      window.removeEventListener("dragenter", onEnter, true);
      window.removeEventListener("dragleave", onLeave, true);
      window.removeEventListener("dragover", onOver, true);
      window.removeEventListener("drop", onDrop, true);
      window.removeEventListener("dragend", onEnd);
    };
  }, []);
  return active;
}
