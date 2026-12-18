import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { pwaStub } from '../../tests/stubs/pwa-register';
import { useEditingGuard } from '../services/pwa/editingGuard';
import { UpdateBanner } from './UpdateBanner';

function FakeEditor() {
  const [open, setOpen] = useState(true);
  useEditingGuard(open);
  return (
    <button type="button" onClick={() => setOpen(false)}>
      Salva
    </button>
  );
}

describe('avviso di aggiornamento', () => {
  beforeEach(() => {
    pwaStub.reset();
  });

  it('non compare se non ci sono aggiornamenti', () => {
    render(<UpdateBanner />);
    expect(screen.queryByText('Nuova versione disponibile')).not.toBeInTheDocument();
  });

  it('compare e aggiorna solo quando lo chiedi', async () => {
    pwaStub.needRefresh = true;
    render(<UpdateBanner />);
    expect(screen.getByText('Nuova versione disponibile')).toBeInTheDocument();
    expect(pwaStub.updateCalls).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Aggiorna' }));
    expect(pwaStub.updateCalls).toBe(1);
  });

  it('resta nascosto durante un inserimento e compare quando finisce', async () => {
    pwaStub.needRefresh = true;
    render(
      <>
        <FakeEditor />
        <UpdateBanner />
      </>,
    );
    expect(screen.queryByText('Nuova versione disponibile')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }));
    expect(screen.getByText('Nuova versione disponibile')).toBeInTheDocument();
  });

  it('si può rimandare', async () => {
    pwaStub.needRefresh = true;
    render(<UpdateBanner />);
    await userEvent.click(screen.getByRole('button', { name: 'Dopo' }));
    expect(screen.queryByText('Nuova versione disponibile')).not.toBeInTheDocument();
    expect(pwaStub.updateCalls).toBe(0);
  });
});
