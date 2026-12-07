import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DocumentRail } from '../components/DocumentRail';
import type { DocRecord } from '../types';

const docs: DocRecord[] = [
  { id: '1', filename: 'alpha.pdf', status: 'ready', created_at: '2026-01-01' },
  { id: '2', filename: 'beta.pdf', status: 'embedding', progress: 80, created_at: '2026-01-02' },
  { id: '3', filename: 'broken.pdf', status: 'error: bad xref', error: 'bad xref', created_at: '2026-01-03' },
];

function renderRail(overrides: Partial<Parameters<typeof DocumentRail>[0]> = {}) {
  const props = {
    docs,
    total: 3,
    selectedIds: [],
    loading: false,
    error: null,
    health: { status: 'ok' as const, database: 'ok', redis: 'ok' },
    onToggle: vi.fn(),
    onSelectAll: vi.fn(),
    onClear: vi.fn(),
    onUpload: vi.fn(),
    onRemove: vi.fn(async () => {}),
    onReprocess: vi.fn(async () => {}),
    onLoadMore: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  render(<DocumentRail {...props} />);
  return props;
}

describe('DocumentRail', () => {
  it('shows one human-readable status per document', () => {
    renderRail();
    const badges = screen.getAllByTestId('file-status-badge').map((element) => element.textContent);
    expect(badges).toEqual(['Ready', 'Embedding', 'bad xref']);
    expect(screen.getAllByTestId('document-row')).toHaveLength(3);
  });

  it('filters the library by filename', async () => {
    const user = userEvent.setup();
    renderRail();
    await user.type(screen.getByLabelText('Filter documents'), 'beta');
    expect(screen.getAllByTestId('document-row')).toHaveLength(1);
    expect(screen.getByText('beta.pdf')).toBeInTheDocument();
  });

  it('focuses the filter with /', () => {
    renderRail();
    fireEvent.keyDown(window, { key: '/' });
    expect(screen.getByLabelText('Filter documents')).toHaveFocus();
  });

  it('only toggles ready documents', async () => {
    const user = userEvent.setup();
    const props = renderRail();
    await user.click(screen.getByLabelText('Select alpha.pdf'));
    expect(props.onToggle).toHaveBeenCalledWith('1');
    expect(screen.getByLabelText('Select beta.pdf')).toBeDisabled();
    expect(screen.getByLabelText('Select broken.pdf')).toBeDisabled();
  });

  it('confirms deletion before calling onRemove', async () => {
    const user = userEvent.setup();
    const props = renderRail();
    await user.click(screen.getByLabelText('Actions for alpha.pdf'));
    await user.click(screen.getByRole('button', { name: 'Delete', exact: true }));
    expect(screen.getByText('Delete this document and its data?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete', exact: true }));
    await waitFor(() => expect(props.onRemove).toHaveBeenCalledWith('1'));
  });
});
