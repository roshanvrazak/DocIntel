import axios from 'axios';
import type { DocRecord, HealthResponse } from '../types';

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL;

// Local dev talks to the API on :8000. A production build is served by nginx,
// which reverse-proxies /api and /health to the backend on the same origin.
export const API_BASE_URL =
  configuredBaseUrl !== undefined && configuredBaseUrl !== null
    ? configuredBaseUrl
    : import.meta.env.DEV
      ? 'http://localhost:8000'
      : '';

const http = axios.create({ baseURL: API_BASE_URL });

export interface DocumentsResponse {
  documents: DocRecord[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export const documentsApi = {
  list: async (page = 1, limit = 100): Promise<DocumentsResponse> =>
    (await http.get<DocumentsResponse>('/api/documents', { params: { page, limit } })).data,

  upload: async (file: File): Promise<DocRecord> => {
    const form = new FormData();
    form.append('file', file);
    return (await http.post<DocRecord>('/api/upload', form)).data;
  },

  remove: (id: string) => http.delete(`/api/documents/${id}`),
  reprocess: (id: string) => http.post(`/api/documents/${id}/reprocess`),
};

export const healthApi = {
  check: async (): Promise<HealthResponse> =>
    (await http.get<HealthResponse>('/health')).data,
};

/** Turn an API failure into something a user can act on. */
export function errorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (axios.isAxiosError(error)) {
    const detail: unknown = error.response?.data?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
      return detail.map((item) => (typeof item === 'object' && item && 'msg' in item ? String(item.msg) : String(item))).join('; ');
    }
    if (error.response?.status === 429) return 'Too many requests. Please wait a moment and try again.';
    if (!error.response) {
      const target = API_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : 'the backend');
      return `Cannot reach the backend at ${target}.`;
    }
  }
  return error instanceof Error ? error.message : fallback;
}
