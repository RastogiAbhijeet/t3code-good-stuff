export const COMPOSER_TYPING_IDLE_MS = 1500;

const EMPTY_HELD: ReadonlySet<string> = new Set();

export function createComposerTypingGuardState() {
  return {
    seen: new Set<string>(),
    held: EMPTY_HELD,
    focused: false,
    lastTypedAt: -Infinity,
  };
}

type TypingGuardState = ReturnType<typeof createComposerTypingGuardState>;

type TypingGuardEvent =
  | { type: "requests"; requestIds: readonly string[]; now: number }
  | { type: "type"; now: number }
  | { type: "focus" | "blur" | "send" | "idle" };

export function updateComposerTypingGuard(state: TypingGuardState, event: TypingGuardEvent) {
  switch (event.type) {
    case "requests": {
      const seen = new Set(state.seen);
      const nextHeld = new Set([...state.held].filter((id) => event.requestIds.includes(id)));
      for (const id of event.requestIds) {
        if (
          !seen.has(id) &&
          state.focused &&
          event.now - state.lastTypedAt < COMPOSER_TYPING_IDLE_MS
        ) {
          nextHeld.add(id);
        }
        seen.add(id);
      }
      const held =
        nextHeld.size === 0
          ? EMPTY_HELD
          : nextHeld.size === state.held.size && [...nextHeld].every((id) => state.held.has(id))
            ? state.held
            : nextHeld;
      return {
        ...state,
        seen,
        held,
      };
    }
    case "type":
      return { ...state, lastTypedAt: event.now };
    case "focus":
      return { ...state, focused: true };
    case "blur":
    case "send":
    case "idle":
      return {
        ...state,
        held: EMPTY_HELD,
        lastTypedAt: -Infinity,
        focused: event.type === "blur" ? false : state.focused,
      };
  }
}

export function createComposerTypingGuardStore(now: () => number = Date.now) {
  let currentScope: string | null = null;
  let currentRequestsKey: string | null = null;
  let state = createComposerTypingGuardState();
  let timeout: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<() => void>();

  const clearTimer = () => {
    if (timeout !== null) {
      clearTimeout(timeout);
      timeout = null;
    }
  };

  const armTimer = (at: number) => {
    clearTimer();
    if (state.held.size === 0 || listeners.size === 0) return;
    timeout = setTimeout(
      () => {
        timeout = null;
        transition(updateComposerTypingGuard(state, { type: "idle" }), now(), true);
      },
      Math.max(0, state.lastTypedAt + COMPOSER_TYPING_IDLE_MS - at),
    );
  };

  const transition = (next: TypingGuardState, at: number, notify: boolean) => {
    const heldChanged = next.held !== state.held;
    state = next;
    armTimer(at);
    if (heldChanged && notify) {
      for (const listener of listeners) listener();
    }
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (state.held.size > 0 && timeout === null) armTimer(now());
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) clearTimer();
      };
    },
    readHeld(scope: string, requestsKey: string): ReadonlySet<string> {
      if (scope === currentScope && requestsKey === currentRequestsKey) {
        return state.held;
      }
      const baseState =
        currentScope === scope
          ? state
          : { ...createComposerTypingGuardState(), focused: state.focused };
      currentScope = scope;
      currentRequestsKey = requestsKey;
      const at = now();
      const requestIds = JSON.parse(requestsKey) as readonly string[];
      transition(
        updateComposerTypingGuard(baseState, { type: "requests", requestIds, now: at }),
        at,
        false,
      );
      return state.held;
    },
    onDraftChange() {
      const at = now();
      transition(updateComposerTypingGuard(state, { type: "type", now: at }), at, true);
    },
    onFocus() {
      transition(updateComposerTypingGuard(state, { type: "focus" }), now(), true);
    },
    onBlur() {
      transition(updateComposerTypingGuard(state, { type: "blur" }), now(), true);
    },
    onSend() {
      transition(updateComposerTypingGuard(state, { type: "send" }), now(), true);
    },
  };
}
