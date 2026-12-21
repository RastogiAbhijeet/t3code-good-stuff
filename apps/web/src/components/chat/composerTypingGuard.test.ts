import { describe, expect, it, vi } from "vite-plus/test";
import {
  COMPOSER_TYPING_IDLE_MS,
  createComposerTypingGuardState,
  createComposerTypingGuardStore,
  updateComposerTypingGuard,
} from "./composerTypingGuard";

function typing() {
  return updateComposerTypingGuard(
    updateComposerTypingGuard(createComposerTypingGuardState(), { type: "focus" }),
    { type: "type", now: 1000 },
  );
}

describe("composer typing guard", () => {
  it.each(["idle"] as const)("releases on %s and never re-holds the request", (type) => {
    let state = updateComposerTypingGuard(typing(), {
      type: "requests",
      requestIds: ["question"],
      now: 1200,
    });
    state = updateComposerTypingGuard(state, { type });
    expect([...state.held]).toEqual([]);
    const released = state.held;
    state = updateComposerTypingGuard(state, { type });
    expect(state.held).toBe(released);
    state = updateComposerTypingGuard(state, { type: "focus" });
    state = updateComposerTypingGuard(state, { type: "type", now: 2000 });
    state = updateComposerTypingGuard(state, { type: "requests", requestIds: [], now: 2100 });
    state = updateComposerTypingGuard(state, {
      type: "requests",
      requestIds: ["question", "new-question"],
      now: 2200,
    });
    expect([...state.held]).toEqual(["new-question"]);
  });

  it("emits no subscriber updates while typing without held requests and holds an arriving request on its first read", () => {
    using _timers = { [Symbol.dispose]: () => vi.useRealTimers() };
    let now = 1_000;
    vi.useFakeTimers({ now });
    const store = createComposerTypingGuardStore(() => now);
    const listener = vi.fn();
    using _sub = { [Symbol.dispose]: store.subscribe(listener) };

    expect([...store.readHeld("draft-1", "[]")]).toEqual([]);
    store.onFocus();
    now = 1_050;
    store.onDraftChange();
    now = 1_100;
    store.onDraftChange();
    expect(listener).not.toHaveBeenCalled();

    // A request arriving mid-keystroke is already held synchronously on its first render read.
    now = 1_150;
    const held = store.readHeld("draft-1", '["approval-1"]');
    expect([...held]).toEqual(["approval-1"]);
    expect(store.readHeld("draft-1", '["approval-1"]')).toBe(held);
    expect(listener).not.toHaveBeenCalled();

    // Idle expiry notifies once and releases the held set.
    now += COMPOSER_TYPING_IDLE_MS;
    vi.advanceTimersByTime(COMPOSER_TYPING_IDLE_MS);
    expect(listener).toHaveBeenCalledTimes(1);
    expect([...store.readHeld("draft-1", '["approval-1"]')]).toEqual([]);
  });
});
