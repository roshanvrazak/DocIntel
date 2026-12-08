import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { documentsApi, errorMessage } from '../services/api';
import type { DocRecord, ProgressUpdate } from '../types';
import { useWebSocket } from './useWebSocket';

const PAGE_SIZE = 100;
const isTerminal = (status: string) =>
  status === 'ready' || status.toLowerCase().startsWith('error');

/**
 * The Library's single source of truth. Uploads, progress, deletion and
 * reprocessing all converge here, so the rail and the chat selection agree.
 */
export function useDocuments() {
  const [docs, setDocs] = useState<DocRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pageRef = useRef(1);

  const load = useCallback(async (targetPage = 1) => {
    try {
      const response = await documentsApi.list(targetPage, PAGE_SIZE);
      pageRef.current = targetPage;
      setPage(targetPage);
      setTotal(response.total);
      setDocs((previous) => {
        const local = previous.filter((doc) => doc.localId);
        const server = response.documents;
        const base = targetPage === 1
          ? server
          : [
              ...previous.filter((doc) => !doc.localId),
              ...server.filter((doc) => !previous.some((existing) => existing.id === doc.id)),
            ];
        return [...base, ...local];
      });
    } catch (cause) {
      setError(errorMessage(cause, 'Could not load the document library.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(1); }, [load]);

  const inFlight = useMemo(
    () => docs
      .filter((doc) => !doc.localId && doc.id && !isTerminal(doc.status))
      .map((doc) => doc.id)
      .slice(0, 5),
    [docs],
  );
  const updates: Record<string, ProgressUpdate> = useWebSocket(inFlight);

  useEffect(() => {
    if (!Object.keys(updates).length) return;
    setDocs((previous) => previous.map((doc) => (
      updates[doc.id] ? { ...doc, status: updates[doc.id].status, progress: updates[doc.id].progress } : doc
    )));
  }, [updates]);

  // WebSocket only emits live events; polling catches reprocesses, missed
  // events and the documents beyond the 5-socket backend limit.
  const processing = docs.some((doc) => !isTerminal(doc.status));
  useEffect(() => {
    if (!processing) return;
    const timer = window.setInterval(() => void load(pageRef.current), 5000);
    return () => window.clearInterval(timer);
  }, [processing, load]);

  const upload = useCallback(async (files: File[]): Promise<string[]> => {
    if (!files.length) return [];
    setError(null);
    const local = files.map((file) => ({
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      localId: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      filename: file.name,
      status: 'uploading',
      created_at: new Date().toISOString(),
      progress: 5,
    }));
    setDocs((previous) => [...local, ...previous]);

    const created: string[] = [];
    await Promise.all(files.map(async (file, index) => {
      try {
        const doc = await documentsApi.upload(file);
        created.push(doc.id);
        setDocs((previous) => previous.map((existing) => (
          existing.localId === local[index].localId
            ? { ...doc, created_at: new Date().toISOString() }
            : existing
        )));
      } catch (cause) {
        const message = errorMessage(cause, 'Upload failed.');
        setDocs((previous) => previous.map((existing) => (
          existing.localId === local[index].localId
            ? { ...existing, status: 'error', error: message }
            : existing
        )));
        setError(message);
      }
    }));

    void load(1);
    return created;
  }, [load]);

  const remove = useCallback(async (id: string) => {
    await documentsApi.remove(id);
    setDocs((previous) => previous.filter((doc) => doc.id !== id));
    setTotal((count) => Math.max(0, count - 1));
  }, []);

  const reprocess = useCallback(async (id: string) => {
    await documentsApi.reprocess(id);
    setDocs((previous) => previous.map((doc) => (
      doc.id === id ? { ...doc, status: 'uploaded', progress: 5, error: undefined } : doc
    )));
  }, []);

  const loadMore = useCallback(() => {
    if (page * PAGE_SIZE < total) void load(page + 1);
  }, [page, total, load]);

  return {
    docs, total, page, loading, error, upload, remove, reprocess, loadMore, refresh: load,
  };
}
