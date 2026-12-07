export type Mode = 'qa' | 'summarize' | 'compare' | 'extract' | 'action_items' | 'timeline';

export interface DocRecord {
  id: string;
  filename: string;
  status: string;
  created_at: string;
  /** Only present for documents added during this browser session. */
  localId?: string;
  error?: string;
  progress?: number;
}

export interface SourceData {
  id: string;
  text: string;
  doc_id?: string | null;
  filename: string;
  page_number?: number | null;
  relevance_score?: number;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: SourceData[];
  stopped?: boolean;
}

export interface ProgressUpdate {
  doc_id: string;
  status: string;
  progress: number;
}

export interface ChatPayload {
  query: string;
  action: Mode;
  doc_ids: string[];
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  database: string;
  redis: string;
}
