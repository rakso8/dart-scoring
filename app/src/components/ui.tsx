// Small pieces the screens share.

import { Component, useState, type ReactNode } from 'react';
import { MAX_NAME, NameError } from '../db/repo.ts';
import { navigate } from '../lib/router.ts';
import { Letters } from './Lettering.tsx';

export function Page({ title, aside, back, children }: {
  title: string;
  /** Beside the title. */
  aside?: string;
  back?: { label: string; to: string };
  children: ReactNode;
}) {
  return (
    <div className="page">
      {back && (
        <div className="head">
          <button type="button" className="text" onClick={() => navigate(back.to)}>‹ {back.label}</button>
        </div>
      )}
      <h1><Letters text={title} size={4} />{aside && <b>{aside}</b>}</h1>
      {children}
    </div>
  );
}

/** A few choices side by side. */
export function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([option, text]) => (
        <button key={option} type="button" aria-pressed={option === value} onClick={() => onChange(option)}>{text}</button>
      ))}
    </div>
  );
}

/** One text field for a player's name. `onSave` throws a NameError when the name won't do. */
export function NameForm({ label, initial = '', button, onSave }: {
  label: string;
  initial?: string;
  button: string;
  onSave: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(name).catch((err: unknown) => setError(err instanceof NameError ? err.message : `Not saved: ${String(err)}`));
      }}
    >
      <label className="field">
        <span>{label}</span>
        <input
          value={name} maxLength={MAX_NAME} autoCapitalize="words" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
        />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="main">{button}</button>
    </form>
  );
}

/** Shows what went wrong instead of an empty screen. */
export class Guard extends Component<{ children: ReactNode }, { error: unknown }> {
  override state = { error: null as unknown };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  override render() {
    if (this.state.error === null) return this.props.children;
    return (
      <div className="page">
        <h1><Letters text="Oops" size={4} /></h1>
        <p>Something went wrong. Your darts are saved.</p>
        <p className="dim">{String(this.state.error)}</p>
        <button type="button" className="main" onClick={() => location.reload()}>Open again</button>
      </div>
    );
  }
}
