import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { TabBar } from './TabBar';

function renderAt(path: string) {
  const { hook } = memoryLocation({ path });
  return render(
    <Router hook={hook}>
      <TabBar />
    </Router>,
  );
}

describe('barra inferiore', () => {
  it('mostra le cinque sezioni nell’ordine previsto', () => {
    renderAt('/');
    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Oggi', 'Diario', 'Aggiungi', 'Progressi', 'Profilo']);
  });

  it('segna la sezione attiva anche nelle sottopagine', () => {
    renderAt('/profilo/privacy');
    expect(screen.getByRole('link', { name: 'Profilo' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Oggi' })).not.toHaveAttribute('aria-current');
  });

  it('il diario resta attivo quando si cambia giorno', () => {
    renderAt('/diario/2026-12-17');
    expect(screen.getByRole('link', { name: 'Diario' })).toHaveAttribute('aria-current', 'page');
  });
});
