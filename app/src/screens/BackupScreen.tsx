import { useRef, useState } from 'react';
import { ask, tell } from '../components/Dialog.tsx';
import { Page } from '../components/ui.tsx';
import {
  BackupError, contents, exportBackup, makeBackup, mergeBackup, previewMerge, readBackup, replaceAll,
  type Backup, type Counts, type MergePreview,
} from '../db/backup.ts';
import { useLastBackup } from '../db/hooks.ts';
import { daysSince, REMIND_AFTER_DAYS } from '../db/repo.ts';
import { clockLabel, count, dateLabel } from '../lib/format.ts';
import { paths } from '../lib/router.ts';

const amounts = ({ players, matches }: { players: number; matches: number }) =>
  `${count(players, 'player')} and ${count(matches, 'match', 'matches')}`;

function lastLabel(last: string | null): string {
  if (last === null) return 'Never';
  const days = daysSince(last);
  return `${dateLabel(last)} (${days === 0 ? 'less than a day ago' : `${count(days, 'day')} ago`})`;
}

const COLUMNS: [keyof Counts, string][] = [['added', 'New'], ['updated', 'Changed'], ['deleted', 'Deleted'], ['kept', 'No change']];

function Preview({ preview }: { preview: MergePreview }) {
  return (
    <>
      <table>
        <thead><tr><td />{COLUMNS.map(([key, label]) => <th key={key}>{label}</th>)}</tr></thead>
        <tbody>
          <tr><th>Players</th>{COLUMNS.map(([key]) => <td key={key}>{preview.players[key]}</td>)}</tr>
          <tr><th>Matches</th>{COLUMNS.map(([key]) => <td key={key}>{preview.matches[key]}</td>)}</tr>
        </tbody>
      </table>
      {preview.closes && <p>The file has an unfinished match. It will be saved as abandoned, because only one match can be played at a time.</p>}
    </>
  );
}

export function BackupScreen() {
  const last = useLastBackup();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; backup: Backup } | null>(null);
  const [preview, setPreview] = useState<MergePreview | null>(null);
  const [busy, setBusy] = useState(false);
  if (last === undefined) return null;

  const close = () => {
    setFile(null);
    setPreview(null);
  };
  /** One thing at a time, and never fail in silence. */
  const run = (failed: string, work: () => Promise<void>) => async () => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      await tell(failed, error instanceof BackupError ? error.message : `${String(error)}. Nothing was changed.`);
    } finally {
      setBusy(false);
    }
  };

  const save = run('No backup was made', async () => {
    if ((await exportBackup()) === 'downloaded') await tell('Backup saved', 'The file is in your downloads. Keep a copy somewhere else too.');
  });
  const open = (chosen: File | undefined) =>
    chosen && void run('This file can’t be used', async () => {
      close();
      setFile({ name: chosen.name, backup: readBackup(await chosen.text()) });
    })();
  const merge = run('Merging failed', async () => {
    await mergeBackup(file!.backup);
    close();
    await tell('Merged', 'The file has been added to what was on this phone.');
  });
  const replace = run('Replacing failed', async () => {
    const yes = await ask({
      title: 'Replace everything?',
      message: `This phone now has ${amounts(contents(await makeBackup()))}. All of it is deleted and replaced by the ${amounts(contents(file!.backup))} in the file. This can’t be undone.`,
      yes: 'Replace all',
      no: 'Cancel',
      danger: true,
    });
    if (!yes) return;
    await replaceAll(file!.backup);
    close();
    await tell('Replaced', 'This phone now has what was in the file.');
  });

  return (
    <Page title="Backup" back={{ label: 'Home', to: paths.home }}>
      <p>Everything is only on this phone, and gone if you remove the app. Save a backup file now and then. The app reminds you after {REMIND_AFTER_DAYS} days.</p>
      <p className="dim">Last backup: {lastLabel(last)}</p>
      <button type="button" className="main" disabled={busy} onClick={() => void save()}>Save a backup</button>
      <p className="dim">On an iPhone, choose Save to Files and then iCloud Drive.</p>

      <h2>Use a backup file</h2>
      <input
        ref={input} type="file" accept=".json,application/json" hidden
        onChange={(e) => {
          open(e.target.files?.[0]);
          e.target.value = ''; // so the same file can be chosen again
        }}
      />
      {!file && <button type="button" disabled={busy} onClick={() => input.current?.click()}>Choose file</button>}
      {file && (
        <section className="card">
          <p><b className="filename">{file.name}</b></p>
          <p className="dim">{dateLabel(file.backup.exportedAt)}, {clockLabel(file.backup.exportedAt)} · {amounts(contents(file.backup))}</p>
          {preview ? (
            <>
              <p>If you merge, this happens. Nothing has changed yet.</p>
              <Preview preview={preview} />
              <button type="button" className="main" disabled={busy} onClick={() => void merge()}>Merge now</button>
              <button type="button" disabled={busy} onClick={() => setPreview(null)}>Back</button>
            </>
          ) : (
            <>
              <p><b>Merge</b> keeps everything here and adds what is new or newer in the file. <b>Replace all</b> deletes everything here first.</p>
              <button type="button" className="main" disabled={busy} onClick={() => void run('Merging failed', async () => setPreview(await previewMerge(file.backup)))()}>Merge…</button>
              <button type="button" className="danger" disabled={busy} onClick={() => void replace()}>Replace all…</button>
              <button type="button" disabled={busy} onClick={close}>Cancel</button>
            </>
          )}
        </section>
      )}
    </Page>
  );
}
