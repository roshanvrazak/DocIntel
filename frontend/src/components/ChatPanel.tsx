import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ChevronDown, Cpu, RotateCw, Send, Square, Trash2, User } from 'lucide-react';
import { MODES, modeById } from '../lib/modes';
import type { ChatPayload, DocRecord, Message, Mode } from '../types';

interface ChatPanelProps {
  mode: Mode;
  onModeChange: (mode: Mode) => void;
  selectedDocs: DocRecord[];
  messages: Message[];
  isGenerating: boolean;
  error: string | null;
  hasDocuments: boolean;
  onSend: (payload: ChatPayload) => void;
  onStop: () => void;
  onRetry: () => void;
  onClear: () => void;
  onOpenLibrary: () => void;
  onSuggestion: (mode: Mode) => void;
}

function Sources({ sources }: { sources: NonNullable<Message['sources']> }) {
  return (
    <div className="mt-4 border-t border-slate-100 pt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Sources</p>
      <div className="mt-1 space-y-1">
        {sources.map((source, index) => (
          <details key={source.id || index} className="rounded-lg bg-slate-50 px-3 py-2">
            <summary className="cursor-pointer text-xs font-semibold text-brand-700">
              [{index + 1}] {source.filename}
              {source.page_number ? ` · p.${source.page_number}` : ''}
            </summary>
            <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-600">{source.text}</p>
          </details>
        ))}
      </div>
    </div>
  );
}

export function ChatPanel({
  mode, onModeChange, selectedDocs, messages, isGenerating, error, hasDocuments,
  onSend, onStop, onRetry, onClear, onOpenLibrary, onSuggestion,
}: ChatPanelProps) {
  const [input, setInput] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const definition = modeById(mode);
  const primary = MODES.filter((item) => !item.overflow);
  const overflow = MODES.filter((item) => item.overflow);

  useEffect(() => {
    if (!isGenerating) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onStop();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isGenerating, onStop]);

  const needsMoreDocs = selectedDocs.length < definition.minDocs;
  const hasPrompt = mode === 'qa' ? input.trim().length > 0 : true;
  const canSend = !isGenerating && !needsMoreDocs && hasPrompt && input.length <= 2000;

  const helper = needsMoreDocs
    ? `${definition.label} needs ${definition.minDocs} selected document${definition.minDocs === 1 ? '' : 's'}.`
    : !hasPrompt
      ? 'Type a question to ask.'
      : null;

  const resize = () => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 128)}px`;
  };

  const submit = () => {
    if (!canSend) return;
    const query = input.trim() || definition.defaultPrompt || '';
    onSend({ query, action: mode, doc_ids: selectedDocs.map((doc) => doc.id) });
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const lastMessage = messages[messages.length - 1];
  const waiting = isGenerating && lastMessage?.role === 'assistant' && !lastMessage.content;

  return (
    <section className="flex h-full min-h-0 flex-col bg-white" aria-label="Agent workspace">
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-3">
        {primary.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={mode === item.id}
            title={item.description}
            onClick={() => onModeChange(item.id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
              mode === item.id ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
        <div className="relative">
          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(!moreOpen)}
            className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-semibold ${
              overflow.some((item) => item.id === mode) ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            More <ChevronDown size={14} />
          </button>
          {moreOpen && (
            <div className="absolute left-0 top-10 z-20 w-52 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
              {overflow.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { onModeChange(item.id); setMoreOpen(false); }}
                  className="block w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50"
                >
                  <span className="block text-sm font-semibold text-slate-800">{item.label}</span>
                  <span className="block text-xs text-slate-500">{item.description}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-xs font-medium text-slate-500" data-testid="selected-summary">
            {selectedDocs.length} selected
          </span>
          <button
            type="button"
            onClick={onClear}
            disabled={!messages.length}
            aria-label="Clear conversation"
            title="Clear conversation"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/60 px-5 py-6" aria-live="polite">
        {error && (
          <div role="alert" data-testid="chat-error" className="mb-5 flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <span className="flex-1">{error}</span>
            <button type="button" onClick={onRetry} className="flex items-center gap-1 rounded-lg bg-white px-2 py-1 font-semibold text-rose-700 hover:bg-rose-100">
              <RotateCw size={13} /> Retry
            </button>
          </div>
        )}

        {messages.length === 0 && !error && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white">
              <Cpu size={22} />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">
              {!hasDocuments ? 'Add a PDF to get started' : selectedDocs.length ? 'Ready when you are' : 'Select documents to begin'}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {!hasDocuments
                ? 'Drop PDFs into the library, then ask questions across them.'
                : selectedDocs.length
                  ? `${selectedDocs.length} document${selectedDocs.length === 1 ? '' : 's'} selected. Ask a question or start a task.`
                  : 'Check the documents you want to include in the answer.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {!hasDocuments ? (
                <button type="button" onClick={onOpenLibrary} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                  Open library
                </button>
              ) : !selectedDocs.length ? (
                <button type="button" onClick={onOpenLibrary} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                  Choose documents
                </button>
              ) : (
                <>
                  <button type="button" onClick={() => onSuggestion('summarize')} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:border-brand-400 hover:text-brand-700">
                    Summarize selection
                  </button>
                  {selectedDocs.length >= 2 && (
                    <button type="button" onClick={() => onSuggestion('compare')} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:border-brand-400 hover:text-brand-700">
                      Compare selection
                    </button>
                  )}
                  <button type="button" onClick={() => onSuggestion('extract')} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:border-brand-400 hover:text-brand-700">
                    Extract key facts
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        <div className="mx-auto max-w-3xl space-y-6">
          {messages.map((message) => (
            <div key={message.id} className={`flex gap-3 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white ${
                message.role === 'user' ? 'bg-slate-800' : 'bg-brand-600'
              }`}>
                {message.role === 'user' ? <User size={16} /> : <Cpu size={16} />}
              </div>
              <div className={`min-w-0 max-w-[85%] rounded-2xl border px-4 py-3 text-sm ${
                message.role === 'user' ? 'border-slate-200 bg-white' : 'border-brand-100 bg-white'
              }`}>
                {message.content ? (
                  <div className="prose prose-sm max-w-none prose-slate" data-testid={message.role === 'assistant' ? 'chat-response' : undefined}>
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {/* Normalise common model artefacts without enabling raw HTML. */}
                      {message.content
                        // 【n】 and 【n†L1-L4】 both mean "source n"; show [n].
                        .replace(/【(\d+)(?:[†:][^】]*)?】/g, '[$1]')
                        .replace(/\[(\d+)[†:][^\]]*\]/g, '[$1]')
                        .replace(/<br\s*\/?>/gi, ' ')}
                    </ReactMarkdown>
                  </div>
                ) : message.role === 'assistant' && !isGenerating ? (
                  <p className="text-slate-400">No answer was returned.</p>
                ) : null}
                {message.stopped && <p className="mt-2 text-xs text-slate-400">Stopped</p>}
                {message.sources && message.sources.length > 0 && <Sources sources={message.sources} />}
              </div>
            </div>
          ))}
          {waiting && (
            <div className="flex gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white"><Cpu size={16} /></div>
              <div className="flex items-center gap-2 rounded-2xl border border-brand-100 bg-white px-4 py-3 text-sm text-slate-500">
                <span className="h-2 w-2 animate-pulse rounded-full bg-brand-600" /> Generating answer…
              </div>
            </div>
          )}
        </div>
      </div>

      <form
        onSubmit={(event) => { event.preventDefault(); submit(); }}
        className="border-t border-slate-200 bg-white p-4"
      >
        <div className="mx-auto flex max-w-3xl items-end gap-2">
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(event) => { setInput(event.target.value); resize(); }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                submit();
              }
            }}
            placeholder={mode === 'qa' ? 'Ask a question about the selected documents…' : 'Optional: add instructions, or press Enter to run'}
            aria-label="Message"
            className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
          {isGenerating ? (
            <button type="button" onClick={onStop} aria-label="Stop generating" title="Stop generating" className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800 text-white hover:bg-slate-700">
              <Square size={16} fill="currentColor" />
            </button>
          ) : (
            <button type="submit" disabled={!canSend} aria-label="Send message" title={helper ?? 'Send message'} className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white hover:bg-brand-700 disabled:bg-slate-200 disabled:text-slate-400">
              <Send size={17} />
            </button>
          )}
        </div>
        <p className="mx-auto mt-2 max-w-3xl text-xs text-slate-500">
          {helper ?? 'Enter to send · Shift+Enter for a new line'}
        </p>
      </form>
    </section>
  );
}
