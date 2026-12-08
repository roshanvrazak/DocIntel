import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink, FileText, MoreHorizontal, RotateCw, Search, Trash2, UploadCloud, X,
} from 'lucide-react';
import type { DocRecord, HealthResponse } from '../types';
import { StatusBadge } from './StatusBadge';

// Empty string in a production build means Phoenix is not exposed publicly.
const PHOENIX_URL =
  import.meta.env.VITE_PHOENIX_URL ?? 'http://localhost:6006';

interface DocumentRailProps {
  docs: DocRecord[];
  total: number;
  selectedIds: string[];
  loading: boolean;
  error: string | null;
  health: HealthResponse | null;
  onToggle: (id: string) => void;
  onSelectAll: () => void;
  onClear: () => void;
  onUpload: (files: File[]) => void;
  onRemove: (id: string) => Promise<void>;
  onReprocess: (id: string) => Promise<void>;
  onLoadMore: () => void;
  onClose: () => void;
}

export function DocumentRail({
  docs, total, selectedIds, loading, error, health,
  onToggle, onSelectAll, onClear, onUpload, onRemove, onReprocess, onLoadMore, onClose,
}: DocumentRailProps) {
  const [search, setSearch] = useState('');
  const [menuId, setMenuId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const selectable = useMemo(() => docs.filter((doc) => doc.status === 'ready' && !doc.localId), [docs]);
  const visible = useMemo(
    () => docs.filter((doc) => doc.filename.toLowerCase().includes(search.trim().toLowerCase())),
    [docs, search],
  );
  const allSelected = selectable.length > 0 && selectable.every((doc) => selectedIds.includes(doc.id));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
      if (event.key === '/' && !typing) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const runAction = async (id: string, action: 'remove' | 'reprocess') => {
    setMenuId(null);
    setActionError(null);
    try {
      if (action === 'remove') {
        await onRemove(id);
        setConfirmId(null);
      } else {
        await onReprocess(id);
      }
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Action failed.');
    }
  };

  const healthText = !health
    ? 'Backend status unknown'
    : `Backend ${health.status} · database ${health.database} · redis ${health.redis}`;

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
            <FileText size={18} />
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight text-slate-900">DocIntel</h1>
            <p className="text-xs text-slate-500">{total} document{total === 1 ? '' : 's'} in library</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close document library"
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
        >
          <X size={18} />
        </button>
      </div>

      <div className="space-y-3 border-b border-slate-200 p-5">
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            if (files.length) onUpload(files);
            event.target.value = '';
          }}
        />
        <div
          data-testid="upload-dropzone"
          onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            // The page also accepts drops anywhere; handle it once, here.
            event.stopPropagation();
            setDragging(false);
            const files = Array.from(event.dataTransfer.files);
            if (files.length) onUpload(files);
          }}
          className={`flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors ${
            dragging ? 'border-brand-500 bg-brand-50' : 'border-slate-300 bg-slate-50'
          }`}
        >
          <UploadCloud size={22} className="text-brand-600" />
          <p className="text-sm font-semibold text-slate-700">Add PDF documents</p>
          <p className="text-xs text-slate-500">Drop files here or choose them</p>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Choose files
          </button>
        </div>

        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            ref={searchRef}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filter documents  /"
            aria-label="Filter documents"
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-700 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-600" data-testid="selected-count">
            {selectedIds.length} selected
          </span>
          <div className="flex gap-3">
            <button type="button" onClick={onSelectAll} disabled={!selectable.length || allSelected} className="font-semibold text-brand-600 disabled:text-slate-300">
              Select all
            </button>
            <button type="button" onClick={onClear} disabled={!selectedIds.length} className="font-semibold text-brand-600 disabled:text-slate-300">
              Clear
            </button>
          </div>
        </div>
      </div>

      {(error || actionError) && (
        <p role="alert" className="border-b border-rose-100 bg-rose-50 px-5 py-2 text-xs text-rose-700">
          {actionError ?? error}
        </p>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3" data-testid="document-library">
        {loading && docs.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-slate-500">Loading documents…</p>
        ) : visible.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-slate-500">
            {search ? 'No documents match that filter.' : 'No documents yet. Add a PDF to get started.'}
          </p>
        ) : (
          <ul className="space-y-1">
            {visible.map((doc) => {
              const selected = selectedIds.includes(doc.id);
              const canSelect = doc.status === 'ready' && !doc.localId;
              return (
                <li key={doc.localId ?? doc.id} data-testid="document-row" className="group rounded-xl border border-transparent px-2 py-2.5 hover:border-slate-200 hover:bg-slate-50">
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={selected}
                      disabled={!canSelect}
                      onChange={() => onToggle(doc.id)}
                      aria-label={`Select ${doc.filename}`}
                      className="mt-1 h-4 w-4 shrink-0 accent-brand-600 disabled:opacity-30"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800" title={doc.filename}>{doc.filename}</p>
                      <div className="mt-1.5">
                        <StatusBadge status={doc.status} progress={doc.progress} detail={doc.error} />
                      </div>
                    </div>
                    <div className="relative">
                      {doc.id && !doc.localId && (
                        <button
                          type="button"
                          aria-label={`Actions for ${doc.filename}`}
                          aria-expanded={menuId === doc.id}
                          onClick={() => setMenuId(menuId === doc.id ? null : doc.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                        >
                          <MoreHorizontal size={17} />
                        </button>
                      )}
                      {menuId === doc.id && (
                        <div className="absolute right-0 top-8 z-20 w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                          <button
                            type="button"
                            onClick={() => void runAction(doc.id, 'reprocess')}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100"
                          >
                            <RotateCw size={14} /> Reprocess
                          </button>
                          <button
                            type="button"
                            onClick={() => { setConfirmId(doc.id); setMenuId(null); }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 size={14} /> Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  {confirmId === doc.id && (
                    <div className="mt-2 ml-7 flex items-center gap-2 rounded-lg bg-rose-50 p-2 text-xs">
                      <span className="flex-1 text-rose-700">Delete this document and its data?</span>
                      <button type="button" onClick={() => setConfirmId(null)} className="rounded px-2 py-1 font-semibold text-slate-600 hover:bg-white">Cancel</button>
                      <button type="button" onClick={() => void runAction(doc.id, 'remove')} className="rounded bg-rose-600 px-2 py-1 font-semibold text-white hover:bg-rose-700">Delete</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {docs.length < total && (
          <button type="button" onClick={onLoadMore} className="mt-3 w-full rounded-lg border border-slate-200 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
            Load more documents
          </button>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
        <span className="flex items-center gap-2" title={healthText}>
          <span className={`h-2 w-2 rounded-full ${
            !health ? 'bg-slate-300' : health.status === 'ok' ? 'bg-emerald-500' : 'bg-amber-500'
          }`} />
          {!health ? 'Offline' : health.status === 'ok' ? 'System healthy' : 'Degraded'}
        </span>
        {PHOENIX_URL && (
          <a href={PHOENIX_URL} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-semibold text-slate-600 hover:text-brand-600">
            Phoenix <ExternalLink size={12} />
          </a>
        )}
      </div>
    </div>
  );
}
