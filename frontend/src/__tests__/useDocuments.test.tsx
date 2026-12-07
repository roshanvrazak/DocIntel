import { act, renderHook, waitFor } from '@testing-library/react';
import { useDocuments } from '../hooks/useDocuments';
import { documentsApi } from '../services/api';
import type { DocRecord } from '../types';

vi.mock('../hooks/useWebSocket', () => ({ useWebSocket: () => ({}) }));
vi.mock('../services/api', () => ({
  API_BASE_URL: 'http://localhost:8000',
  documentsApi: {
    list: vi.fn(),
    upload: vi.fn(),
    remove: vi.fn(),
    reprocess: vi.fn(),
  },
  errorMessage: (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback,
}));

const listed: DocRecord = { id: '1', filename: 'alpha.pdf', status: 'ready', created_at: '2026-01-01' };

describe('useDocuments', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(documentsApi.list).mockResolvedValue({
      documents: [listed], total: 1, page: 1, limit: 100, pages: 1,
    });
  });

  it('loads the library once', async () => {
    const { result } = renderHook(() => useDocuments());
    await waitFor(() => expect(result.current.docs).toEqual([listed]));
    expect(documentsApi.list).toHaveBeenCalledWith(1, 100);
    expect(result.current.loading).toBe(false);
  });

  it('adds an uploaded document and returns its id for selection', async () => {
    const created = { ...listed, id: '2', filename: 'new.pdf' };
    vi.mocked(documentsApi.upload).mockResolvedValue(created);
    const { result } = renderHook(() => useDocuments());
    await waitFor(() => expect(result.current.docs).toHaveLength(1));

    // The refresh after upload now shows the persisted document.
    vi.mocked(documentsApi.list).mockImplementation(async () => ({
      documents: [listed, created], total: 2, page: 1, limit: 100, pages: 1,
    }));

    let ids: string[] = [];
    await act(async () => {
      ids = await result.current.upload([new File(['%PDF'], 'new.pdf', { type: 'application/pdf' })]);
    });
    expect(ids).toEqual(['2']);
    await waitFor(() => expect(result.current.docs.some((doc) => doc.filename === 'new.pdf')).toBe(true));
  });

  it('marks a failed upload instead of leaving a spinner', async () => {
    vi.mocked(documentsApi.upload).mockRejectedValue(new Error('File exceeds the 50 MB size limit.'));
    const { result } = renderHook(() => useDocuments());
    await waitFor(() => expect(result.current.docs).toHaveLength(1));

    await act(async () => {
      await result.current.upload([new File(['%PDF'], 'huge.pdf', { type: 'application/pdf' })]);
    });
    expect(result.current.docs.find((doc) => doc.filename === 'huge.pdf')?.status).toBe('error');
    expect(result.current.error).toContain('size limit');
  });

  it('resets status when reprocessing', async () => {
    vi.mocked(documentsApi.reprocess).mockResolvedValue({ data: {} });
    const { result } = renderHook(() => useDocuments());
    await waitFor(() => expect(result.current.docs).toHaveLength(1));

    await act(async () => { await result.current.reprocess('1'); });
    expect(result.current.docs[0].status).toBe('uploaded');
  });
});
