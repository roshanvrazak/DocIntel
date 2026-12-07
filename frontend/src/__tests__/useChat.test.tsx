import { act, renderHook } from '@testing-library/react';
import { useChat } from '../hooks/useChat';
import type { ChatPayload } from '../types';

const payload: ChatPayload = { query: 'Revenue?', action: 'qa', doc_ids: ['1'] };
const encoder = new TextEncoder();

function streamResponse(chunks: string[]) {
  return {
    ok: true,
    status: 200,
    body: {
      getReader: () => {
        let index = 0;
        return {
          read: async () => (
            index < chunks.length
              ? { done: false, value: encoder.encode(chunks[index++]) }
              : { done: true, value: undefined }
          ),
        };
      },
    },
  };
}

describe('useChat', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('streams an answer and parses citations', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => streamResponse([
      'Revenue was ',
      '$4.2M.',
      '\n\n__CITATIONS_JSON__\n[{"id":"1","filename":"alpha.pdf","text":"Revenue 4.2M","page_number":2}]',
    ])));
    const { result } = renderHook(() => useChat());

    await act(async () => { await result.current.send(payload); });

    expect(result.current.messages).toHaveLength(2);
    expect(result.current.messages[1].content).toBe('Revenue was $4.2M.');
    expect(result.current.messages[1].sources?.[0].page_number).toBe(2);
    expect(result.current.isGenerating).toBe(false);
  });

  it('renders an error sentinel as an error, not an answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => streamResponse([
      '\n__DOCINTEL_ERROR__\n{"message":"The agent failed while processing this request."}',
    ])));
    const { result } = renderHook(() => useChat());

    await act(async () => { await result.current.send(payload); });

    expect(result.current.error).toBe('The agent failed while processing this request.');
    expect(result.current.messages).toHaveLength(1);
  });

  it('surfaces backend validation text', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false,
      status: 422,
      json: async () => ({ detail: [{ msg: 'Query cannot be empty.' }] }),
    })));
    const { result } = renderHook(() => useChat());

    await act(async () => { await result.current.send(payload); });

    expect(result.current.error).toBe('Query cannot be empty.');
    expect(result.current.messages).toHaveLength(1);
  });

  it('persists the conversation locally', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => streamResponse(['Done.'])));
    const { result } = renderHook(() => useChat());
    await act(async () => { await result.current.send(payload); });

    const stored = window.localStorage.getItem('docintel.conversation.v1');
    expect(JSON.parse(stored ?? '[]')).toHaveLength(2);

    act(() => result.current.clear());
    expect(window.localStorage.getItem('docintel.conversation.v1')).toBeNull();
  });
});
