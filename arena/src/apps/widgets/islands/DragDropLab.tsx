import { useState, type DragEvent } from 'react';
import { Panel, Status, ready } from './ui';

function DragDropLab() {
  return (
    <>
      <SortableChecklist />
      <FileMover />
    </>
  );
}

const STEPS = ['Write changelog', 'Bump version', 'Run tests', 'Tag release', 'Deploy to production'];

/** Moves the item at `from` to index `to`, like Array.prototype.splice twice. */
function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/**
 * A sortable list built on HTML5 drag events (dragstart, dragover, drop), which locator.dragTo() drives.
 * Dropping an item on another puts it in that item's place. Move up / Move down buttons do the same by keyboard.
 */
function SortableChecklist() {
  const [items, setItems] = useState(STEPS);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  function onDrop(event: DragEvent<HTMLLIElement>, target: string) {
    event.preventDefault();
    const source = dragging ?? event.dataTransfer.getData('text/plain');
    setDragging(null);
    setOver(null);
    if (!source || source === target) return;
    setItems((list) => move(list, list.indexOf(source), list.indexOf(target)));
  }

  return (
    <Panel
      title="Release checklist"
      description="Drag the steps into the order you'll do them, then save. Dropping a step on another takes its place."
    >
      <ol className="flex flex-col gap-2" aria-label="Release steps">
        {items.map((item, i) => (
          <li
            key={item}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('text/plain', item);
              e.dataTransfer.effectAllowed = 'move';
              setDragging(item);
            }}
            onDragEnd={() => {
              setDragging(null);
              setOver(null);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (over !== item) setOver(item);
            }}
            onDragLeave={() => setOver((o) => (o === item ? null : o))}
            onDrop={(e) => onDrop(e, item)}
            className={[
              'flex cursor-grab items-center gap-3 rounded-lg border bg-app-surface px-3 py-2',
              over === item && dragging !== item ? 'border-app-accent' : 'border-app-line',
              dragging === item ? 'opacity-50' : '',
            ].join(' ')}
          >
            <span aria-hidden="true" className="text-app-muted">
              ⠿
            </span>
            <span className="flex-1">{item}</span>
            <span className="flex gap-1">
              <button
                type="button"
                className="app-btn app-btn-secondary px-2 py-0.5 text-xs"
                aria-label={`Move ${item} up`}
                disabled={i === 0}
                onClick={() => setItems((list) => move(list, i, i - 1))}
              >
                ↑
              </button>
              <button
                type="button"
                className="app-btn app-btn-secondary px-2 py-0.5 text-xs"
                aria-label={`Move ${item} down`}
                disabled={i === items.length - 1}
                onClick={() => setItems((list) => move(list, i, i + 1))}
              >
                ↓
              </button>
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="app-btn"
          onClick={() => setStatus(`Saved order: ${items.join(', ')}.`)}
        >
          Save order
        </button>
        <button
          type="button"
          className="app-btn app-btn-secondary"
          onClick={() => {
            setItems(STEPS);
            setStatus('Order reset.');
          }}
        >
          Reset order
        </button>
      </div>
      <Status>{status}</Status>
    </Panel>
  );
}

type Folder = 'Inbox' | 'Archive';
const FILES: { name: string; folder: Folder }[] = [
  { name: 'invoice-0042.pdf', folder: 'Inbox' },
  { name: 'contract-signed.docx', folder: 'Inbox' },
  { name: 'team-photo.png', folder: 'Inbox' },
  { name: 'q2-report.xlsx', folder: 'Archive' },
];

/** Drag file cards from one folder to the other. */
function FileMover() {
  const [files, setFiles] = useState(FILES);
  const [status, setStatus] = useState('');
  const [over, setOver] = useState<Folder | null>(null);

  function drop(event: DragEvent<HTMLElement>, folder: Folder) {
    event.preventDefault();
    setOver(null);
    const name =
      event.dataTransfer.getData('application/x-widget-file') || event.dataTransfer.getData('text/plain');
    const file = files.find((f) => f.name === name);
    if (!file || file.folder === folder) return;
    setFiles((list) => list.map((f) => (f.name === name ? { ...f, folder } : f)));
    setStatus(`Moved ${name} to ${folder}.`);
  }

  return (
    <Panel title="File manager" description="Drag files between the two folders.">
      <div className="grid gap-3 sm:grid-cols-2">
        {(['Inbox', 'Archive'] as Folder[]).map((folder) => {
          const inside = files.filter((f) => f.folder === folder);
          const headingId = `folder-${folder}`;
          return (
            <section
              key={folder}
              aria-labelledby={headingId}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(folder);
              }}
              onDragLeave={() => setOver((o) => (o === folder ? null : o))}
              onDrop={(e) => drop(e, folder)}
              className={[
                'min-h-40 rounded-lg border-2 border-dashed p-3',
                over === folder ? 'border-app-accent bg-app-raised' : 'border-app-line-strong',
              ].join(' ')}
            >
              <h3 id={headingId} className="mb-2 font-semibold">
                {folder} ({inside.length})
              </h3>
              <ul className="flex flex-col gap-2" aria-label={`${folder} files`}>
                {inside.map((f) => (
                  <li
                    key={f.name}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-widget-file', f.name);
                      e.dataTransfer.setData('text/plain', f.name);
                    }}
                    className="cursor-grab rounded border border-app-line bg-app-surface px-3 py-2 font-mono text-sm"
                  >
                    {f.name}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <Status>{status}</Status>
    </Panel>
  );
}

export default ready(DragDropLab);
