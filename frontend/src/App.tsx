import { useCallback, useEffect, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { FileText, Menu } from 'lucide-react';
import { ChatPanel } from './components/ChatPanel';
import { DocumentRail } from './components/DocumentRail';
import { useChat } from './hooks/useChat';
import { useDocuments } from './hooks/useDocuments';
import { useHealth } from './hooks/useHealth';
import { modeById } from './lib/modes';
import type { Mode } from './types';

export default function App() {
  const library = useDocuments();
  const { upload: uploadDocuments } = library;
  const health = useHealth();
  const chat = useChat();
  const [mode, setMode] = useState<Mode>('qa');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dragDepth, setDragDepth] = useState(0);
  const autoSelect = useRef(new Set<string>());

  // A document is selectable only while it is ready and present in the library.
  // Newly uploaded documents are checked as soon as ingestion finishes.
  useEffect(() => {
    const ready = new Set(
      library.docs.filter((doc) => doc.status === 'ready' && !doc.localId).map((doc) => doc.id),
    );
    setSelectedIds((previous) => {
      const kept = previous.filter((id) => ready.has(id));
      const added = [...autoSelect.current].filter((id) => ready.has(id) && !kept.includes(id));
      added.forEach((id) => autoSelect.current.delete(id));
      if (kept.length === previous.length && !added.length) return previous;
      return [...kept, ...added];
    });
  }, [library.docs]);

  const handleUpload = useCallback(async (files: File[]) => {
    const ids = await uploadDocuments(files);
    ids.forEach((id) => autoSelect.current.add(id));
  }, [uploadDocuments]);

  const selectedDocs = library.docs.filter((doc) => selectedIds.includes(doc.id));

  const runSuggestion = (suggested: Mode) => {
    const prompt = modeById(suggested).defaultPrompt;
    if (!prompt) return;
    setMode(suggested);
    chat.send({ query: prompt, action: suggested, doc_ids: selectedIds });
  };

  const dragEvent = (event: DragEvent) =>
    event.dataTransfer.types.includes('Files');

  return (
    <div
      className="flex h-screen overflow-hidden bg-slate-50 text-slate-900"
      onDragEnter={(event) => { if (dragEvent(event)) { event.preventDefault(); setDragDepth((depth) => depth + 1); } }}
      onDragOver={(event) => { if (dragEvent(event)) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; } }}
      onDragLeave={() => setDragDepth((depth) => Math.max(0, depth - 1))}
      onDrop={(event) => {
        event.preventDefault();
        setDragDepth(0);
        const files = Array.from(event.dataTransfer.files).filter((file) => file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'));
        if (files.length) void handleUpload(files);
      }}
    >
      {drawerOpen && (
        <button
          type="button"
          aria-label="Close document library"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
        />
      )}

      <aside className={`fixed inset-y-0 left-0 z-40 w-[88vw] max-w-[380px] transform border-r border-slate-200 bg-white shadow-xl transition-transform lg:static lg:z-auto lg:w-[360px] lg:translate-x-0 lg:shadow-none ${
        drawerOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
        <DocumentRail
          docs={library.docs}
          total={library.total}
          selectedIds={selectedIds}
          loading={library.loading}
          error={library.error}
          health={health}
          onToggle={(id) => setSelectedIds((previous) => (
            previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id]
          ))}
          onSelectAll={() => setSelectedIds(
            library.docs.filter((doc) => doc.status === 'ready' && !doc.localId).map((doc) => doc.id),
          )}
          onClear={() => setSelectedIds([])}
          onUpload={(files) => void handleUpload(files)}
          onRemove={library.remove}
          onReprocess={library.reprocess}
          onLoadMore={library.loadMore}
          onClose={() => setDrawerOpen(false)}
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open document library"
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
          >
            <Menu size={20} />
          </button>
          <div className="flex items-center gap-2">
            <FileText size={18} className="text-brand-600" />
            <span className="font-bold">DocIntel</span>
          </div>
          <span className="ml-auto text-xs text-slate-500">{selectedIds.length} selected</span>
        </div>

        <main className="min-h-0 flex-1 lg:p-5">
          <div className="h-full overflow-hidden lg:rounded-2xl lg:border lg:border-slate-200 lg:shadow-sm">
            <ChatPanel
              mode={mode}
              onModeChange={setMode}
              selectedDocs={selectedDocs}
              messages={chat.messages}
              isGenerating={chat.isGenerating}
              error={chat.error}
              hasDocuments={library.docs.length > 0}
              onSend={(payload) => void chat.send(payload)}
              onStop={chat.stop}
              onRetry={chat.retry}
              onClear={chat.clear}
              onOpenLibrary={() => setDrawerOpen(true)}
              onSuggestion={runSuggestion}
            />
          </div>
        </main>
      </div>

      {dragDepth > 0 && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center border-4 border-dashed border-brand-400 bg-brand-50/80">
          <p className="text-lg font-bold text-brand-700">Drop PDFs to add them to the library</p>
        </div>
      )}
    </div>
  );
}
