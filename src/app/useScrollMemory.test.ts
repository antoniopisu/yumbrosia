import { describe, expect, it } from 'vitest';
import { createScrollMemory, scrollTargetFor } from './useScrollMemory';

describe('posizione di scorrimento tra le schermate', () => {
  it('una schermata nuova si apre dall’inizio, anche se la precedente era scorsa', () => {
    const memory = createScrollMemory();
    memory.positions.set('/diario', 600);
    expect(scrollTargetFor(memory, '/diario', '/profilo', false)).toBe(0);
  });

  it('tornando alla pagina sopra si ritrova la posizione', () => {
    const memory = createScrollMemory();
    expect(scrollTargetFor(memory, '/', '/profilo', false)).toBe(0);
    memory.positions.set('/profilo', 420);
    expect(scrollTargetFor(memory, '/profilo', '/profilo/obiettivi', false)).toBe(0);
    memory.positions.set('/profilo/obiettivi', 90);
    expect(scrollTargetFor(memory, '/profilo/obiettivi', '/profilo', false)).toBe(420);
  });

  it('tornando da dove si era venuti si ritrova la posizione (Diario → Aggiungi → Diario)', () => {
    const memory = createScrollMemory();
    memory.positions.set('/diario/2026-12-19', 800);
    expect(scrollTargetFor(memory, '/diario/2026-12-19', '/aggiungi/cena/2026-12-19', false)).toBe(0);
    expect(scrollTargetFor(memory, '/aggiungi/cena/2026-12-19', '/diario/2026-12-19', false)).toBe(800);
  });

  it('Indietro del browser ripristina la posizione salvata', () => {
    const memory = createScrollMemory();
    memory.positions.set('/progressi', 300);
    expect(scrollTargetFor(memory, '/profilo', '/progressi', true)).toBe(300);
  });

  it('riaprire una schermata dopo esserne usciti la mostra di nuovo dall’inizio', () => {
    const memory = createScrollMemory();
    scrollTargetFor(memory, '/profilo', '/profilo/obiettivi', false);
    memory.positions.set('/profilo/obiettivi', 250);
    scrollTargetFor(memory, '/profilo/obiettivi', '/profilo', false);
    expect(scrollTargetFor(memory, '/profilo', '/profilo/obiettivi', false)).toBe(0);
  });

  it('la Home non conta come pagina sopra le altre: è un tab come gli altri', () => {
    const memory = createScrollMemory();
    memory.positions.set('/', 500);
    scrollTargetFor(memory, '/', '/diario', false);
    scrollTargetFor(memory, '/diario', '/progressi', false);
    expect(scrollTargetFor(memory, '/progressi', '/', false)).toBe(0);
  });
});
