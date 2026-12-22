import { useState, useSyncExternalStore } from "react";
import { createComposerTypingGuardStore } from "./composerTypingGuard";

export function useComposerTypingGuard(scope: string, requestIds: readonly string[]) {
  const requestsKey = JSON.stringify(requestIds);
  const [store] = useState(() => createComposerTypingGuardStore());
  const heldRequestIds = useSyncExternalStore(store.subscribe, () =>
    store.readHeld(scope, requestsKey),
  );
  return {
    heldRequestIds,
    onDraftChange: store.onDraftChange,
    onFocus: store.onFocus,
    onBlur: store.onBlur,
    onSend: store.onSend,
  };
}
