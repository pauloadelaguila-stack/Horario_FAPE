import { describe, expect, it } from 'vitest';
import { HorariosFape } from '../src/components/horarios-fape.js';

/** Flag de vista de la tabla (2026-11-15). Se invocan los mismos hooks que
 * usan los otros tests (connectedCallback/willUpdate) sobre la instancia. */
type StyleInternals = {
  tableStyle: string;
  _tableStyle: 'modern' | 'original';
  _toggleTableStyle(): void;
  willUpdate(changed: Map<string, unknown>): void;
};

function setup(): StyleInternals {
  return new HorariosFape() as unknown as StyleInternals;
}

describe('vista de la tabla (flag tableStyle)', () => {
  it('por defecto es moderna', () => {
    expect(setup()._tableStyle).toBe('modern');
  });

  it('_toggleTableStyle alterna moderna <-> original', () => {
    const el = setup();
    el._toggleTableStyle();
    expect(el._tableStyle).toBe('original');
    el._toggleTableStyle();
    expect(el._tableStyle).toBe('modern');
  });

  it('asignar la propiedad pública siembra el estado interno', () => {
    const el = setup();
    el.tableStyle = 'original';
    el.willUpdate(new Map([['tableStyle', 'modern']]));
    expect(el._tableStyle).toBe('original');
  });

  it('un valor inválido cae en moderna', () => {
    const el = setup();
    el._toggleTableStyle(); // original
    el.tableStyle = 'neon';
    el.willUpdate(new Map([['tableStyle', 'modern']]));
    expect(el._tableStyle).toBe('modern');
  });
});
