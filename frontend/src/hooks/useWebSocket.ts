import { useEffect, useMemo, useRef, useState } from 'react';
import type { ProgressUpdate } from '../types';

function defaultWebSocketBase(): string {
  const configured = import.meta.env.VITE_WS_BASE_URL;
  if (configured) return configured;
  if (import.meta.env.DEV) return 'ws://localhost:8000/ws/progress';
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${window.location.host}/ws/progress`;
}

const WS_BASE_URL = defaultWebSocketBase();

/**
 * Closing a socket that is still connecting makes browsers log
 * "WebSocket is closed before the connection is established". Defer the close
 * until the handshake finishes, or drop it silently if it never opens.
 */
function closeSocket(socket: WebSocket): void {
  socket.onclose = null;
  socket.onmessage = null;
  if (socket.readyState === WebSocket.CONNECTING) {
    socket.addEventListener('open', () => socket.close(), { once: true });
    return;
  }
  socket.close();
}

/**
 * Live ingestion updates for the documents that are still in flight.
 * The caller keeps the list small (the backend allows 5 sockets per client).
 */
export function useWebSocket(docIds: string[]): Record<string, ProgressUpdate> {
  const [updates, setUpdates] = useState<Record<string, ProgressUpdate>>({});
  const sockets = useRef(new Map<string, WebSocket>());
  const timers = useRef(new Set<number>());
  const idsRef = useRef<string[]>([]);
  const mounted = useRef(true);
  const key = docIds.join('|');
  // IDs are opaque and never contain '|'; memoising on the joined key keeps a
  // re-render with a fresh array from tearing down live sockets.
  const ids = useMemo(() => (key ? key.split('|') : []), [key]);

  idsRef.current = ids;

  useEffect(() => {
    const active = new Set(ids);

    sockets.current.forEach((socket, id) => {
      if (!active.has(id)) {
        closeSocket(socket);
        sockets.current.delete(id);
      }
    });
    setUpdates((previous) =>
      Object.fromEntries(Object.entries(previous).filter(([id]) => active.has(id))),
    );

    ids.forEach((id) => {
      if (sockets.current.has(id)) return;

      const connect = () => {
        if (!mounted.current || !idsRef.current.includes(id)) return;
        const socket = new WebSocket(`${WS_BASE_URL}/${id}`);
        sockets.current.set(id, socket);

        socket.onmessage = (event) => {
          try {
            const update = JSON.parse(event.data) as ProgressUpdate;
            setUpdates((previous) => ({ ...previous, [id]: update }));
          } catch {
            // Ignore malformed progress messages; polling is the fallback.
          }
        };
        socket.onclose = () => {
          if (sockets.current.get(id) === socket) sockets.current.delete(id);
          if (mounted.current && idsRef.current.includes(id)) {
            const timer = window.setTimeout(() => {
              timers.current.delete(timer);
              connect();
            }, 3000);
            timers.current.add(timer);
          }
        };
      };

      connect();
    });
  }, [ids]);

  useEffect(() => {
    const pendingTimers = timers.current;
    const openSockets = sockets.current;
    mounted.current = true;
    return () => {
      mounted.current = false;
      pendingTimers.forEach((timer) => window.clearTimeout(timer));
      pendingTimers.clear();
      openSockets.forEach(closeSocket);
      openSockets.clear();
    };
  }, []);

  return updates;
}
