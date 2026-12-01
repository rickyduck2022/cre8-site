import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TutorialGuide, useAppMode, useMobileLayout, type TutorialLessonId, type TutorialProgress, type TutorialStep, type TutorialStartRequest } from "@craft/ui";
import { getOnboardingLessons, onboardingLessons } from "./lessons";
import { TutorialFocus } from "./TutorialFocus";

interface ProgressResponse {
  version: 1;
  desktop: TutorialProgress;
  mobile: TutorialProgress;
}
function isPlatformProgress(value: unknown): value is TutorialProgress {
  return typeof value === "object" && value !== null && "dismissed" in value && typeof value.dismissed === "boolean"
    && "completed" in value && Array.isArray(value.completed)
    && value.completed.every((id: unknown) => onboardingLessons.some((lesson) => lesson.id === id));
}
function isProgressResponse(value: unknown): value is ProgressResponse {
  return typeof value === "object" && value !== null && "version" in value && value.version === 1
    && "desktop" in value && isPlatformProgress(value.desktop) && "mobile" in value && isPlatformProgress(value.mobile);
}

async function requestProgress(signal: AbortSignal, body?: unknown): Promise<ProgressResponse> {
  const response = await fetch("/api/onboarding", {
    credentials: "same-origin", signal,
    ...(body === undefined ? {} : {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    }),
  });
  const result: unknown = await response.json();
  if (!response.ok) {
    const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : `Tutorial progress request failed (${response.status}).`;
    throw new Error(message);
  }
  if (!isProgressResponse(result)) throw new Error("The server returned invalid tutorial progress. Please retry.");
  return result;
}

export function Tutorials({ ownerId, isOpen, onOpenChange, onAction, onNavigateStep, onStepChange, startRequest, preferredGroupId, onStartHandled, onWalkthroughEnd }: {
  ownerId: string; isOpen: boolean; onOpenChange: (open: boolean) => void; onAction: (action: string) => void;
  onNavigateStep?: (step: TutorialStep) => void;
  onStepChange?: (step: TutorialStep | null) => void;
  startRequest?: TutorialStartRequest; preferredGroupId?: string;
  onStartHandled?: () => void; onWalkthroughEnd?: () => void;
}) {
  const mobile = useMobileLayout();
  const mode = useAppMode();
  const lessons = useMemo(() => getOnboardingLessons(mode), [mode]);
  const platform = mobile ? "mobile" : "desktop";
  const [savedProgress, setProgress] = useState<{ ownerId: string; value: ProgressResponse } | null>(null);
  const progress = savedProgress?.ownerId === ownerId ? savedProgress.value : null;
  const handledStarts = useRef(new Set<string>());
  const [welcomeSuppressed, setWelcomeSuppressed] = useState(false);
  const [signupActive, setSignupActive] = useState(false);
  const pendingStart = startRequest && !handledStarts.current.has(startRequest.id) ? startRequest : undefined;
  useEffect(() => { handledStarts.current.clear(); setWelcomeSuppressed(false); setSignupActive(false); }, [ownerId]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [activeStep, setActiveStep] = useState<TutorialStep | null>(null);
  const [pauseForSpace, setPauseForSpace] = useState(false);
  const pause = useCallback(() => setPauseForSpace(true), []);
  const updateStep = useCallback((step: TutorialStep | null) => {
    if (!step) setPauseForSpace(false);
    setActiveStep(step); onStepChange?.(step);
  }, [onStepChange]);
  const lifetime = useRef<AbortController | null>(null);
  const saving = useRef<AbortController | null>(null);
  const offered = useRef(new Set<string>());
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    saving.current = null; setBusy(false);
    setLoading(true); setProgress(null); setError(""); offered.current.clear();
    void requestProgress(controller.signal).then((result) => {
      if (!controller.signal.aborted) setProgress({ ownerId, value: result });
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Tutorial progress could not be loaded.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [ownerId, reload]);
  const save = useCallback(async (lessonId?: TutorialLessonId) => {
    const controller = lifetime.current;
    if (!controller || controller.signal.aborted || saving.current === controller) return false;
    saving.current = controller; setBusy(true); setError("");
    try {
      const result = await requestProgress(controller.signal, { ownerId, platform, action: lessonId ? "complete" : "dismiss", ...(lessonId ? { lessonId } : {}) });
      if (controller.signal.aborted) return false;
      setProgress({ ownerId, value: result });
      return true;
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Tutorial progress could not be saved.");
      return false;
    } finally {
      if (saving.current === controller) {
        saving.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  }, [ownerId, platform]);
  const complete = useCallback(async (lessonId: TutorialLessonId) => {
    // Reading the optional introduction does not complete Explorer's action lesson.
    if (mode === "simple" && lessonId === "workspace") return true;
    return save(lessonId);
  }, [mode, save]);
  useEffect(() => {
    if ((isOpen || pendingStart || signupActive) && progress && !busy && !progress[platform].dismissed && !offered.current.has(platform)) {
      offered.current.add(platform);
      void save();
    }
  }, [isOpen, pendingStart?.id, signupActive, progress, platform, save, busy]);
  return <><TutorialGuide key={`${ownerId}:${pendingStart || signupActive ? "signup" : platform}`} lessons={lessons} progress={progress?.[platform] ?? null}
    startRequest={pendingStart} startReady={Boolean(progress?.[platform].dismissed)}
    preferredGroupId={preferredGroupId} showWelcome={!welcomeSuppressed}
    onStartHandled={() => { if (pendingStart) handledStarts.current.add(pendingStart.id); setWelcomeSuppressed(true); setSignupActive(true); onStartHandled?.(); }}
    onWalkthroughEnd={() => { setSignupActive(false); onWalkthroughEnd?.(); }}
    isOpen={isOpen} onOpenChange={onOpenChange} loading={loading} busy={busy} error={error} pauseForSpace={pauseForSpace}
    onRetry={() => { if (pendingStart && progress && !progress[platform].dismissed) void save(); else setReload((value) => value + 1); }}
    onDismiss={save} onComplete={complete} onAction={onAction} onStepChange={updateStep} onNavigateStep={onNavigateStep} />
    <TutorialFocus step={activeStep} welcome={!pendingStart && !welcomeSuppressed && !isOpen && !activeStep && Boolean(progress && !progress[platform].dismissed)} onUnavailableSpace={pause} /></>;
}
