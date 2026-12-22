// Pop-ups. `await ask({...})` works from anywhere, <Sheet> holds any content.

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';

function Modal({ label, className, onClose, children }: { label: string; className: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // The dialog fills its own box, so a click on the element itself is a click beside it.
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="inside">{children}</div>
    </dialog>
  );
}

/** `top` keeps a sheet with a text field clear of the keyboard. */
export function Sheet({ title, top, onClose, children }: { title: string; top?: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Modal label={title} className={top ? 'sheet top' : 'sheet'} onClose={onClose}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="text" onClick={onClose}>Close</button>
      </header>
      {children}
    </Modal>
  );
}

interface Question {
  title: string;
  message?: string;
  yes: string;
  /** Left out: a message with one button. */
  no?: string;
  danger?: boolean;
}

let current: (Question & { answer: (yes: boolean) => void }) | null = null;
const listeners = new Set<() => void>();

function show(next: typeof current) {
  current = next;
  listeners.forEach((listener) => listener());
}

/** True for `yes`. Closing it in any other way is `no`. */
export function ask(question: Question): Promise<boolean> {
  current?.answer(false);
  return new Promise((answer) => show({ ...question, answer }));
}

export const tell = (title: string, message?: string) => ask({ title, message, yes: 'OK' });

export function DialogHost() {
  const question = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
  if (!question) return null;
  const close = (yes: boolean) => {
    show(null);
    question.answer(yes);
  };
  return (
    <Modal key={question.title} label={question.title} className="ask" onClose={() => close(false)}>
      <h2>{question.title}</h2>
      {question.message && <p>{question.message}</p>}
      <div className="pair">
        {question.no && <button type="button" onClick={() => close(false)}>{question.no}</button>}
        <button type="button" className={question.danger ? 'danger' : 'main'} onClick={() => close(true)}>{question.yes}</button>
      </div>
    </Modal>
  );
}
