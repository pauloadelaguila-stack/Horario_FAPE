import { describe, expect, it } from 'vitest';
import { HorariosFape } from '../src/components/horarios-fape.js';
import type { Employee } from '../src/core/models.js';

/**
 * Validaciones del modal "Equipo (dev)" (confirmado 2026-10-31): agregar
 * exige nombre no vacío y no duplicado; quitar nunca puede dejar el
 * equipo en 0. Se invoca directamente sobre la instancia (mismo patrón
 * que test/drag-swap.test.ts) en vez de montar el DOM completo.
 */
type TeamInternals = {
  _team: Employee[];
  _newMemberName: string;
  _newMemberTipo: string;
  _newMemberCorreo: string;
  _newMemberDisponible: boolean;
  _teamWarning: string | null;
  _onAddMember(): void;
  _onRemoveMember(nombre: string): void;
};

function setup(team: Employee[]): TeamInternals {
  const el = new HorariosFape() as unknown as TeamInternals;
  el._team = team;
  el._newMemberName = '';
  el._newMemberTipo = 'Devos';
  el._newMemberCorreo = '';
  el._newMemberDisponible = true;
  el._teamWarning = null;
  return el;
}

const BASE_TEAM: Employee[] = [
  { nombre: 'Junior', tipo: 'Fape', disponible: true, correo: 'a@x.pe' },
  { nombre: 'Angela', tipo: 'Devos', disponible: true, correo: 'b@x.pe' },
];

describe('modal Equipo (dev): _onAddMember', () => {
  it('agrega un colaborador nuevo con los datos del formulario', () => {
    const el = setup(BASE_TEAM);
    el._newMemberName = 'Marco';
    el._newMemberTipo = 'Fape';
    el._newMemberCorreo = 'marco@x.pe';
    el._newMemberDisponible = false;
    el._onAddMember();
    expect(el._team).toHaveLength(3);
    expect(el._team[2]).toEqual({ nombre: 'Marco', tipo: 'Fape', disponible: false, correo: 'marco@x.pe' });
    expect(el._teamWarning).toBeNull();
    expect(el._newMemberName).toBe(''); // el formulario se limpia tras agregar
  });

  it('rechaza un nombre vacío (o solo espacios) sin tocar el equipo', () => {
    const el = setup(BASE_TEAM);
    el._newMemberName = '   ';
    el._onAddMember();
    expect(el._team).toHaveLength(2);
    expect(el._teamWarning).toContain('nombre');
  });

  it('rechaza un nombre duplicado (sin distinguir mayúsculas) sin pisar al existente', () => {
    const el = setup(BASE_TEAM);
    el._newMemberName = 'angela'; // ya existe "Angela"
    el._newMemberCorreo = 'otra@x.pe';
    el._onAddMember();
    expect(el._team).toHaveLength(2);
    expect(el._team[1]).toEqual(BASE_TEAM[1]); // Angela original intacta
    expect(el._teamWarning).toContain('Ya existe');
  });

  it('deja correo vacío como undefined, no como string vacío', () => {
    const el = setup(BASE_TEAM);
    el._newMemberName = 'Daniel';
    el._newMemberCorreo = '   ';
    el._onAddMember();
    expect(el._team[2]!.correo).toBeUndefined();
  });
});

describe('modal Equipo (dev): _onRemoveMember', () => {
  it('quita a la persona indicada', () => {
    const el = setup(BASE_TEAM);
    el._onRemoveMember('Junior');
    expect(el._team.map((e) => e.nombre)).toEqual(['Angela']);
  });

  it('bloquea dejar el equipo en 0 colaboradores', () => {
    const el = setup([BASE_TEAM[0]!]);
    el._onRemoveMember('Junior');
    expect(el._team).toHaveLength(1);
    expect(el._teamWarning).toContain('al menos 1');
  });
});
