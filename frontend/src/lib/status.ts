export type StatusTone = 'queued' | 'working' | 'ready' | 'error';

export interface StatusView {
  label: string;
  detail?: string;
  tone: StatusTone;
  progress?: number;
}

/** Translate raw ingestion statuses into one honest, readable vocabulary. */
export function describeStatus(status: string, progress?: number): StatusView {
  const value = status.toLowerCase();

  if (value.startsWith('error')) {
    return { label: 'Failed', detail: value.slice(value.indexOf(':') + 1).trim() || undefined, tone: 'error' };
  }
  if (value === 'ready') return { label: 'Ready', tone: 'ready', progress: 100 };
  if (value === 'uploading') return { label: 'Uploading', tone: 'working', progress: progress ?? 5 };
  if (value === 'uploaded' || value === 'queued') {
    return { label: 'Queued', tone: 'queued', progress: progress ?? 5 };
  }
  if (value.startsWith('embedding')) {
    const counts = value.match(/(\d+)\/(\d+)/);
    return {
      label: 'Embedding',
      detail: counts ? `${counts[1]}/${counts[2]}` : undefined,
      tone: 'working',
      progress: progress ?? 75,
    };
  }
  if (value === 'chunking') return { label: 'Chunking', tone: 'working', progress: progress ?? 50 };
  if (value === 'parsing') return { label: 'Parsing', tone: 'working', progress: progress ?? 10 };

  return { label: status, tone: 'queued', progress };
}
