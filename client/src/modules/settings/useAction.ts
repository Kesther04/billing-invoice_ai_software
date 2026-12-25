import { useState } from "react";

interface ActionState { busy: boolean; error: string | null; done: string | null }

/** Runs one save at a time and keeps the message to show beside its button.
 *  `action` returns the success message. */
export function useAction() {
  const [state, setState] = useState<ActionState>({ busy: false, error: null, done: null });

  const run = async (action: () => Promise<string>) => {
    setState({ busy: true, error: null, done: null });
    try {
      const done = await action();
      setState({ busy: false, error: null, done });
    } catch (err) {
      setState({ busy: false, error: err instanceof Error ? err.message : "Something went wrong. Please try again.", done: null });
    }
  };

  const fail = (error: string) => setState({ busy: false, error, done: null });
  const clear = () => setState({ busy: false, error: null, done: null });

  return { ...state, run, fail, clear };
}
