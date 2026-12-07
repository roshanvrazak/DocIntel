import { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../services/api';
import type { ChatPayload, Message, SourceData } from '../types';

const STORAGE_KEY = 'docintel.conversation.v1';
const ERROR_SENTINEL = '__DOCINTEL_ERROR__\n';
const CITATION_SENTINEL = '\n\n__CITATIONS_JSON__\n';

interface Marker {
  index: number;
  complete: boolean;
  kind: 'error' | 'citations';
  sentinel: string;
}

/** Find a sentinel even while it is still arriving byte by byte. */
function findMarker(raw: string, sentinel: string): { index: number; complete: boolean } | null {
  const index = raw.indexOf(sentinel);
  if (index >= 0) return { index, complete: true };
  for (let length = 1; length < sentinel.length; length += 1) {
    const prefix = sentinel.slice(0, length);
    if (raw.endsWith(prefix)) return { index: raw.length - prefix.length, complete: false };
  }
  return null;
}

function parseStream(raw: string): { text: string; sources?: SourceData[]; error?: string } {
  const markers: Marker[] = [
    { kind: 'error' as const, sentinel: ERROR_SENTINEL, ...(findMarker(raw, ERROR_SENTINEL) ?? { index: -1, complete: false }) },
    { kind: 'citations' as const, sentinel: CITATION_SENTINEL, ...(findMarker(raw, CITATION_SENTINEL) ?? { index: -1, complete: false }) },
  ].filter((marker) => marker.index >= 0).sort((a, b) => a.index - b.index);

  const first = markers[0];
  if (!first) return { text: raw };
  const text = raw.slice(0, first.index);
  if (!first.complete) return { text };

  const payload = raw.slice(first.index + first.sentinel.length);
  if (first.kind === 'error') {
    try {
      const parsed = JSON.parse(payload) as { message?: string };
      return { text, error: parsed.message ?? 'The agent failed to answer this request.' };
    } catch {
      return { text, error: 'The agent failed to answer this request.' };
    }
  }
  try {
    return { text, sources: JSON.parse(payload) as SourceData[] };
  } catch {
    return { text };
  }
}

function readStoredMessages(): Message[] {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as Message[]) : [];
  } catch {
    return [];
  }
}

export function useChat() {
  const [messages, setMessages] = useState<Message[]>(readStoredMessages);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const lastRequest = useRef<ChatPayload | null>(null);

  useEffect(() => {
    if (messages.length) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    else window.localStorage.removeItem(STORAGE_KEY);
  }, [messages]);

  const send = useCallback(async (payload: ChatPayload) => {
    if (isGenerating) return;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    lastRequest.current = payload;

    const assistantId = `${Date.now()}-assistant`;
    setError(null);
    setIsGenerating(true);
    setMessages((previous) => [
      ...previous,
      { id: `${Date.now()}-user`, role: 'user', content: payload.query },
      { id: assistantId, role: 'assistant', content: '' },
    ]);

    try {
      const response = await fetch(`${API_BASE_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: abort.signal,
      });
      if (!response.ok) {
        let detail = `Request failed (${response.status}).`;
        try {
          const body = await response.json() as { detail?: unknown };
          const value = body.detail;
          if (typeof value === 'string') detail = value;
          else if (Array.isArray(value)) detail = value.map((item) => (
            typeof item === 'object' && item && 'msg' in item ? String(item.msg) : String(item)
          )).join('; ');
        } catch { /* keep the status-based message */ }
        throw new Error(detail);
      }
      if (!response.body) throw new Error('This browser cannot read streamed responses.');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let raw = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        raw += decoder.decode(value, { stream: true });
        const parsed = parseStream(raw);
        setMessages((previous) => previous.map((message) => (
          message.id === assistantId
            ? { ...message, content: parsed.text, sources: parsed.sources ?? message.sources }
            : message
        )));
      }

      const final = parseStream(raw);
      if (final.error) {
        setMessages((previous) => previous.filter((message) => message.id !== assistantId));
        setError(final.error);
      } else {
        setMessages((previous) => previous.map((message) => (
          message.id === assistantId
            ? { ...message, content: final.text.trim(), sources: final.sources }
            : message
        )));
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') {
        setMessages((previous) => previous.map((message) => (
          message.id === assistantId ? { ...message, stopped: true } : message
        )));
      } else {
        setMessages((previous) => previous.filter((message) => message.id !== assistantId));
        setError(cause instanceof Error ? cause.message : 'Could not reach the agent.');
      }
    } finally {
      setIsGenerating(false);
      if (controller.current === abort) controller.current = null;
    }
  }, [isGenerating]);

  const stop = useCallback(() => controller.current?.abort(), []);
  const clear = useCallback(() => {
    controller.current?.abort();
    setMessages([]);
    setError(null);
    lastRequest.current = null;
  }, []);
  const retry = useCallback(() => {
    const payload = lastRequest.current;
    if (!payload) return;
    setMessages((previous) => previous.slice(0, -1));
    setError(null);
    void send(payload);
  }, [send]);

  return { messages, isGenerating, error, send, stop, clear, retry };
}
