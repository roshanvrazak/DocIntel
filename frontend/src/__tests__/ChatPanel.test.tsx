import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChatPanel } from '../components/ChatPanel';
import type { DocRecord, Message } from '../types';

const docs: DocRecord[] = [{ id: '1', filename: 'alpha.pdf', status: 'ready', created_at: '2026-01-01' }];

function renderChat(overrides: Partial<Parameters<typeof ChatPanel>[0]> = {}) {
  const props = {
    mode: 'qa' as const,
    onModeChange: vi.fn(),
    selectedDocs: docs,
    messages: [] as Message[],
    isGenerating: false,
    error: null,
    hasDocuments: true,
    onSend: vi.fn(),
    onStop: vi.fn(),
    onRetry: vi.fn(),
    onClear: vi.fn(),
    onOpenLibrary: vi.fn(),
    onSuggestion: vi.fn(),
    ...overrides,
  };
  render(<ChatPanel {...props} />);
  return props;
}

describe('ChatPanel', () => {
  it('explains why sending is blocked when no documents are ready', () => {
    renderChat({ selectedDocs: [], hasDocuments: false });
    expect(screen.getByText('Add a PDF to get started')).toBeInTheDocument();
    expect(screen.getByLabelText('Send message')).toBeDisabled();
    expect(screen.getByText(/needs 1 selected document/)).toBeInTheDocument();
  });

  it('requires a question in Ask mode', async () => {
    const user = userEvent.setup();
    const props = renderChat();
    expect(screen.getByLabelText('Send message')).toBeDisabled();
    expect(screen.getByText('Type a question to ask.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Message'), 'What is the revenue?');
    await user.click(screen.getByLabelText('Send message'));
    expect(props.onSend).toHaveBeenCalledWith({
      query: 'What is the revenue?', action: 'qa', doc_ids: ['1'],
    });
  });

  it('changes mode when a mode chip is clicked', async () => {
    const user = userEvent.setup();
    const props = renderChat();
    await user.click(screen.getByRole('button', { name: 'Summarize' }));
    expect(props.onModeChange).toHaveBeenCalledWith('summarize');
  });

  it('uses a mode prompt when the text box is empty', async () => {
    const user = userEvent.setup();
    const props = renderChat({ mode: 'summarize' });
    await user.click(screen.getByLabelText('Send message'));
    expect(props.onSend).toHaveBeenCalledWith({
      query: 'Summarize the selected documents.', action: 'summarize', doc_ids: ['1'],
    });
  });

  it('requires two documents for Compare', () => {
    renderChat({ mode: 'compare' });
    expect(screen.getByLabelText('Send message')).toBeDisabled();
    expect(screen.getByText('Compare needs 2 selected documents.')).toBeInTheDocument();
  });

  it('renders streamed answers with expandable sources', async () => {
    const user = userEvent.setup();
    renderChat({
      messages: [{
        id: 'a', role: 'assistant', content: 'The revenue was $4.2M.',
        sources: [{ id: 's1', filename: 'alpha.pdf', text: 'Revenue was $4.2M', page_number: 2 }],
      }],
    });
    expect(screen.getByTestId('chat-response')).toHaveTextContent('$4.2M');
    await user.click(screen.getByText('[1] alpha.pdf · p.2'));
    expect(screen.getByText('Revenue was $4.2M')).toBeInTheDocument();
  });

  it('normalises model citation markers to source numbers', () => {
    renderChat({
      messages: [{
        id: 'b', role: 'assistant',
        content: 'The fee is EUR 48,000 【1†L1-L3】 and 【2】 confirms it.',
      }],
    });
    const text = screen.getByTestId('chat-response').textContent ?? '';
    expect(text).toContain('[1]');
    expect(text).toContain('[2]');
    expect(text).not.toContain('【');
  });

  it('shows real errors with a retry action and a stop button while generating', async () => {
    const user = userEvent.setup();
    const props = renderChat({ error: 'Query contains disallowed content.', isGenerating: true });
    expect(screen.getByTestId('chat-error')).toHaveTextContent('Query contains disallowed content.');
    await user.click(screen.getByRole('button', { name: /Retry/ }));
    expect(props.onRetry).toHaveBeenCalled();
    await user.click(screen.getByLabelText('Stop generating'));
    expect(props.onStop).toHaveBeenCalled();
  });
});
