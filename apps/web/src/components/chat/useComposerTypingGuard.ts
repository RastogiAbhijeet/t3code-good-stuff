import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  COMPOSER_TYPING_IDLE_MS,
  createComposerTypingGuardState,
  updateComposerTypingGuard,
} from "./composerTypingGuard";

const EMPTY_HELD: ReadonlySet<string> = new Set();

function clearIdleTimer(timeoutRef: { current: number | null }) {
  if (timeoutRef.current !== null) {
    window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
  }
}

function commitTypingGuardState(
  stateRef: { current: ReturnType<typeof createComposerTypingGuardState> },
  timeoutRef: { current: number | null },
  setHeldRequestIds: (held: ReadonlySet<string>) => void,
  next: ReturnType<typeof createComposerTypingGuardState>,
  now: number,
) {
  const previousHeld = stateRef.current.held;
  stateRef.current = next;
  if (next.held !== previousHeld) {
    setHeldRequestIds(next.held.size === 0 ? EMPTY_HELD : next.held);
  }
  clearIdleTimer(timeoutRef);
  if (next.held.size > 0) {
    timeoutRef.current = window.setTimeout(
      () => {
        timeoutRef.current = null;
        commitTypingGuardState(
          stateRef,
          timeoutRef,
          setHeldRequestIds,
          updateComposerTypingGuard(stateRef.current, { type: "idle" }),
          Date.now(),
        );
      },
      Math.max(0, next.lastTypedAt + COMPOSER_TYPING_IDLE_MS - now),
    );
  }
}

export function useComposerTypingGuard(scope: string, requestIds: readonly string[]) {
  const requestsKey = JSON.stringify(requestIds);
  const [heldRequestIds, setHeldRequestIds] = useState<ReadonlySet<string>>(EMPTY_HELD);
  const scopeRef = useRef<string | null>(null);
  const stateRef = useRef(createComposerTypingGuardState());
  const timeoutRef = useRef<number | null>(null);

  // Keep `focused` and `lastTypedAt` in a ref so typing never triggers React re-renders unless
  // requests are actually held; sync incoming request sets before paint so held approvals never flash.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- syncs typing guard state with changing scope/requestIds before paint without per-keystroke React state updates
  useLayoutEffect(() => {
    const parsedRequestIds = JSON.parse(requestsKey) as readonly string[];
    const baseState =
      scopeRef.current === scope
        ? stateRef.current
        : { ...createComposerTypingGuardState(), focused: stateRef.current.focused };
    scopeRef.current = scope;
    const now = Date.now();
    commitTypingGuardState(
      stateRef,
      timeoutRef,
      setHeldRequestIds,
      updateComposerTypingGuard(baseState, {
        type: "requests",
        requestIds: parsedRequestIds,
        now,
      }),
      now,
    );
  }, [scope, requestsKey]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears the pending idle release timer on unmount
  useEffect(() => () => clearIdleTimer(timeoutRef), []);

  const onDraftChange = () => {
    const now = Date.now();
    commitTypingGuardState(
      stateRef,
      timeoutRef,
      setHeldRequestIds,
      updateComposerTypingGuard(stateRef.current, { type: "type", now }),
      now,
    );
  };
  const onFocus = () => {
    const now = Date.now();
    commitTypingGuardState(
      stateRef,
      timeoutRef,
      setHeldRequestIds,
      updateComposerTypingGuard(stateRef.current, { type: "focus" }),
      now,
    );
  };
  const onBlur = () => {
    const now = Date.now();
    commitTypingGuardState(
      stateRef,
      timeoutRef,
      setHeldRequestIds,
      updateComposerTypingGuard(stateRef.current, { type: "blur" }),
      now,
    );
  };
  const onSend = () => {
    const now = Date.now();
    commitTypingGuardState(
      stateRef,
      timeoutRef,
      setHeldRequestIds,
      updateComposerTypingGuard(stateRef.current, { type: "send" }),
      now,
    );
  };

  return { heldRequestIds, onDraftChange, onFocus, onBlur, onSend };
}
