/**
 * Fix round 3: "does the page hold input the reader has not sent yet?" for the PWA update notice.
 *
 * Only controls inside a rendered `<form>` count: navigation and filter controls (the chest picker,
 * the month field, Home's context links) live outside forms, and a control or subtree inside a form
 * can opt out with `data-dirty-ignore`. A form `data-dirty="true"` is always dirty.
 *
 * Default values cannot tell: React keeps `defaultValue` in step with a controlled input and never
 * resets `defaultSelected` on a controlled select. So each form gets a baseline, read the moment the
 * reader first reaches into it (focus, pointer or key), and is dirty only while a control the reader
 * changed differs from that baseline. Reset and closing the dialog it sits in forget it; a form inside
 * a closed dialog, a `[hidden]` subtree or no longer in the document never counts.
 *
 * Fix round 4: submitting does not forget it, because the send can fail. A form forgets only once it is
 * sent: it leaves the document, its dialog closes, or the component calls `markFormSaved` (for a form that
 * stays on screen with the saved values).
 */

const IGNORE = "[data-dirty-ignore]";
const SAVED_EVENT = "mimic:form-saved";

/** Tells the update notice that this form's input was sent successfully; the next edit starts a new baseline. */
export function markFormSaved(form: HTMLFormElement | null | undefined) {
  form?.dispatchEvent(new Event(SAVED_EVENT, { bubbles: true }));
}

type FormControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

type FormState = {
  /** The value of every control when the reader first reached into the form. */
  baseline: Map<FormControl, string>;
  /** Controls the reader changed (input or change event). */
  touched: Set<FormControl>;
};

function isControl(element: unknown): element is FormControl {
  return (
    element instanceof HTMLInputElement ||
    element instanceof HTMLSelectElement ||
    element instanceof HTMLTextAreaElement
  );
}

function counts(control: FormControl) {
  return !control.closest(IGNORE) && !(control instanceof HTMLInputElement && control.type === "hidden");
}

function valueOf(control: FormControl) {
  if (control instanceof HTMLInputElement && (control.type === "checkbox" || control.type === "radio")) {
    return String(control.checked);
  }
  if (control instanceof HTMLSelectElement) {
    return Array.from(control.selectedOptions, (option) => option.value).join("\u0000");
  }
  return control.value;
}

function controlsOf(form: HTMLFormElement) {
  return Array.from(form.elements).filter(isControl).filter(counts);
}

function isRendered(form: HTMLFormElement) {
  return form.isConnected && !form.closest("dialog:not([open]), [hidden]");
}

function formOf(target: EventTarget | null) {
  if (target instanceof HTMLFormElement) return target;
  if (isControl(target)) return target.form;
  return target instanceof Element ? target.closest("form") : null;
}

export type FormDirtyTracker = {
  isDirty: () => boolean;
  dispose: () => void;
};

/**
 * Watches the document. `onSettled` runs (after the page has had a moment to react) whenever the
 * answer may have changed: an edit, a submit, a save, a reset, a dialog closing.
 */
export function trackFormDirty(doc: Document, onSettled: () => void = () => {}): FormDirtyTracker {
  const states = new WeakMap<HTMLFormElement, FormState>();
  let pending: number | undefined;
  const view = doc.defaultView ?? window;

  const settleSoon = () => {
    if (pending !== undefined) view.clearTimeout(pending);
    pending = view.setTimeout(() => {
      pending = undefined;
      onSettled();
    }, 0);
  };

  const stateOf = (form: HTMLFormElement) => {
    let state = states.get(form);
    if (!state) {
      state = { baseline: new Map(controlsOf(form).map((control) => [control, valueOf(control)])), touched: new Set() };
      states.set(form, state);
    }
    return state;
  };

  // Before any edit: focus, pointer and keys all arrive before the value changes.
  const reach = (event: Event) => {
    const form = formOf(event.target);
    if (form) stateOf(form);
  };

  // Settled after the event: a state change here would render before React's own handler reads the new value,
  // and a controlled field with a render pending would lose the character just typed.
  const edit = (event: Event) => {
    const control = event.target;
    if (!isControl(control) || !control.form || !counts(control)) {
      settleSoon();
      return;
    }
    const known = states.has(control.form);
    const state = stateOf(control.form);
    // Reached without focus, pointer or key (a script, an autofill): the old value is gone, so the
    // control counts as changed.
    if (!known) state.baseline.delete(control);
    state.touched.add(control);
    settleSoon();
  };

  const forget = (event: Event) => {
    const form = formOf(event.target);
    if (form) states.delete(form);
    settleSoon();
  };

  const closed = (event: Event) => {
    if (event.target instanceof HTMLDialogElement) {
      for (const form of Array.from(event.target.querySelectorAll("form"))) states.delete(form);
    }
    settleSoon();
  };

  const listeners: [string, (event: Event) => void][] = [
    ["focusin", reach],
    ["pointerdown", reach],
    ["keydown", reach],
    ["input", edit],
    ["change", edit],
    ["submit", settleSoon],
    [SAVED_EVENT, forget],
    ["reset", forget],
    ["close", closed],
  ];
  for (const [type, listener] of listeners) doc.addEventListener(type, listener, true);

  const isDirty = () => {
    for (const form of Array.from(doc.forms)) {
      if (!isRendered(form)) continue;
      if (form.matches('[data-dirty="true"]')) return true;
      const state = states.get(form);
      if (!state) continue;
      for (const control of state.touched) {
        if (!control.isConnected || control.form !== form || !counts(control)) continue;
        if (!state.baseline.has(control) || state.baseline.get(control) !== valueOf(control)) return true;
      }
    }
    return false;
  };

  return {
    isDirty,
    dispose: () => {
      if (pending !== undefined) view.clearTimeout(pending);
      for (const [type, listener] of listeners) doc.removeEventListener(type, listener, true);
    },
  };
}
