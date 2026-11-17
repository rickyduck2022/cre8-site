import { createContext, useContext, useId, useLayoutEffect, useRef } from "react";

export type AppMode = "simple" | "explorer";
export interface ModeChangeGuard { busy: boolean; close: () => void }
export const AppModeContext = createContext<{
  mode: AppMode;
  registerGuard?: (id: string, guard: { current: ModeChangeGuard }) => () => void;
}>({ mode: "explorer" });

export const useAppMode = () => useContext(AppModeContext).mode;

export function useModeChangeGuard(enabled: boolean, busy: boolean, close: () => void) {
  const { registerGuard } = useContext(AppModeContext);
  const id = useId();
  const current = useRef({ busy, close });
  current.current = { busy, close };
  useLayoutEffect(() => enabled ? registerGuard?.(id, current) : undefined, [enabled, id, registerGuard]);
}
