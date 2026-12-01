import { useEffect, type HTMLAttributes, type Ref, type RefObject } from "react";

export type ScrollTriggerProps = HTMLAttributes<HTMLDivElement> & { ref?: Ref<HTMLDivElement> };

export function useScrollTrigger(
  triggerRef: RefObject<HTMLDivElement | null>,
  onIntersect: (() => void) | undefined,
  root: Element | null = null,
  rootMargin = "0px",
) {
  useEffect(() => {
    debugger;
    const trigger = triggerRef.current;
    if (!trigger || !onIntersect || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) onIntersect();
    }, { root, rootMargin });
    observer.observe(trigger);
    return () => observer.disconnect();
  }, [triggerRef, onIntersect, root, rootMargin]);
}

export function ScrollTrigger({ className, ...props }: ScrollTriggerProps) {
  return (
    <div
      {...props}
      aria-hidden="true"
      className={["scroll-trigger", className].filter(Boolean).join(" ")}
    />
  );
}
