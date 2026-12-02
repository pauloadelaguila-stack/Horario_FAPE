import { describe, expect, it } from 'vitest';
import { HorariosFape } from '../src/components/horarios-fape.js';
import type { Employee } from '../src/core/models.js';

type OnboardInternals = {
  team: Employee[];
  _team: Employee[];
  _onboardEmployee: string;
  _onboardDesde: string;
  _onboardHasta: string;
  _calendarAnchor: string | null;
  _calendarWarning: string | null;
  _saveOnboardModal(): void;
  _removeOnboard(nombre: string): void;
  _onboardConflict(nombre: string, inicio: string, fin: string): string | null;
  _onOnboardDayClick(fecha: string): void;
  _onboardingEmployeeForWeek(week: { label: string; dates: string[] }): Employee | null;
  _onboardCount(): number;
};

const NOMBRES = ['A', 'B', 'C', 'D', 'E', 'F'];

function makeTeam(n: number): Employee[] {
  return NOMBRES.slice(0, n).map((nombre) => ({ nombre, tipo: 'Devos', disponible: true }));
}

function setup(n = 6): OnboardInternals {
  const el = new HorariosFape() as unknown as OnboardInternals;
  el.team = makeTeam(n);
  el._team = makeTeam(n);
  el._calendarAnchor = null;
  el._calendarWarning = null;
  return el;
}

describe('modal Nuevo ingreso', () => {
  it('guardar escribe nuevo_ingreso en _team sin tocar la propiedad pública team', () => {
    const el = setup();
    el._onboardEmployee = 'B';
    el._onboardDesde = '2026-11-16';
    el._onboardHasta = '2026-11-18';
    el._saveOnboardModal();
    expect(el._team.find((e) => e.nombre === 'B')!.nuevo_ingreso).toEqual({ inicio: '2026-11-16', fin: '2026-11-18' });
    expect(el._team.find((e) => e.nombre === 'A')!.nuevo_ingreso).toBeUndefined();
    expect(el.team.every((e) => e.nuevo_ingreso === undefined)).toBe(true);
  });

  it('guardar de nuevo para la misma persona reemplaza el rango', () => {
    const el = setup();
    el._onboardEmployee = 'B';
    el._onboardDesde = '2026-11-16';
    el._onboardHasta = '2026-11-18';
    el._saveOnboardModal();
    el._onboardDesde = '2026-11-23';
    el._onboardHasta = '2026-11-25';
    el._saveOnboardModal();
    expect(el._team.find((e) => e.nombre === 'B')!.nuevo_ingreso).toEqual({ inicio: '2026-11-23', fin: '2026-11-25' });
  });

  it('_removeOnboard lo deja en null', () => {
    const el = setup();
    el._onboardEmployee = 'B';
    el._onboardDesde = '2026-11-16';
    el._saveOnboardModal();
    expect(el._team.find((e) => e.nombre === 'B')!.nuevo_ingreso).toEqual({ inicio: '2026-11-16', fin: '2026-11-16' });
    el._removeOnboard('B');
    expect(el._team.find((e) => e.nombre === 'B')!.nuevo_ingreso).toBeNull();
  });

  it('con 5 disponibles no guarda y deja el aviso', () => {
    const el = setup(5);
    el._onboardEmployee = 'B';
    el._onboardDesde = '2026-11-16';
    el._onboardHasta = '2026-11-18';
    el._saveOnboardModal();
    expect(el._team.find((e) => e.nombre === 'B')!.nuevo_ingreso).toBeUndefined();
    expect(el._calendarWarning).toContain('6 o más');
  });

  it('no guarda si otra persona ya tiene nuevo ingreso en esas semanas', () => {
    const el = setup();
    el._team = el._team.map((e) => (e.nombre === 'A' ? { ...e, nuevo_ingreso: { inicio: '2026-11-16', fin: '2026-11-18' } } : e));
    el._onboardEmployee = 'B';
    el._onboardDesde = '2026-11-20';
    el._onboardHasta = '2026-11-27';
    el._saveOnboardModal();
    expect(el._team.find((e) => e.nombre === 'B')!.nuevo_ingreso).toBeUndefined();
    expect(el._calendarWarning).toContain('A ya tiene un nuevo ingreso');
  });

  it('_onboardConflict detecta cruce por semana completa y devuelve null si no se tocan', () => {
    const el = setup();
    el._team = el._team.map((e) => (e.nombre === 'A' ? { ...e, nuevo_ingreso: { inicio: '2026-11-16', fin: '2026-11-18' } } : e));
    expect(el._onboardConflict('B', '2026-11-20', '2026-11-27')).toBe('A');
    expect(el._onboardConflict('B', '2026-11-23', '2026-11-27')).toBeNull();
    // el único rango existente es de la misma persona
    expect(el._onboardConflict('A', '2026-11-16', '2026-11-20')).toBeNull();
  });

  it('el 2do clic del calendario antes del 1ro ordena el rango', () => {
    const el = setup();
    el._onOnboardDayClick('2026-11-20');
    el._onOnboardDayClick('2026-11-17');
    expect(el._onboardDesde).toBe('2026-11-17');
    expect(el._onboardHasta).toBe('2026-11-20');
    // un 3er clic empieza un rango nuevo
    el._onOnboardDayClick('2026-11-25');
    expect(el._onboardDesde).toBe('2026-11-25');
    expect(el._onboardHasta).toBe('');
  });
});

/** Arma una "semana" de prueba (Lunes..Domingo, 7 fechas ISO consecutivas),
 * mismo patrón que `week()` en test/week-header.test.ts (replicado acá, no
 * importado, según el brief). */
function week(start: string): { label: string; dates: string[] } {
  const [y, m, d] = start.split('-').map(Number) as [number, number, number];
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(y, m - 1, d + i);
    dates.push(
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`,
    );
  }
  return { label: `Semana ${start}`, dates };
}

describe('_onboardingEmployeeForWeek / _onboardCount', () => {
  it('devuelve la persona cuando el rango se cruza con la semana (lunes-sábado), aunque empiece a mitad de semana', () => {
    const el = setup();
    // Semana lunes 2026-11-16 a domingo 2026-11-22. El rango de nuevo ingreso
    // de B empieza el miércoles 2026-11-18, dentro de esa semana: la semana
    // completa cuenta (fórmula de overlap, no chequeo día a día).
    el._team = el._team.map((e) =>
      e.nombre === 'B' ? { ...e, nuevo_ingreso: { inicio: '2026-11-18', fin: '2026-11-25' } } : e,
    );
    const found = el._onboardingEmployeeForWeek(week('2026-11-16'));
    expect(found?.nombre).toBe('B');
  });

  it('devuelve null cuando el rango no se cruza con la semana (totalmente antes o totalmente después)', () => {
    const el = setup();
    el._team = el._team.map((e) =>
      e.nombre === 'B' ? { ...e, nuevo_ingreso: { inicio: '2026-11-02', fin: '2026-11-06' } } : e,
    );
    expect(el._onboardingEmployeeForWeek(week('2026-11-16'))).toBeNull();

    el._team = el._team.map((e) =>
      e.nombre === 'B' ? { ...e, nuevo_ingreso: { inicio: '2026-12-07', fin: '2026-12-12' } } : e,
    );
    expect(el._onboardingEmployeeForWeek(week('2026-11-16'))).toBeNull();
  });

  it('devuelve null cuando nadie en _team tiene nuevo_ingreso', () => {
    const el = setup();
    expect(el._onboardingEmployeeForWeek(week('2026-11-16'))).toBeNull();
  });

  it('_onboardCount devuelve 0 sin nadie registrado y el conteo correcto con alguien registrado', () => {
    const el = setup();
    expect(el._onboardCount()).toBe(0);
    el._team = el._team.map((e) =>
      e.nombre === 'B' ? { ...e, nuevo_ingreso: { inicio: '2026-11-18', fin: '2026-11-25' } } : e,
    );
    expect(el._onboardCount()).toBe(1);
  });
});
