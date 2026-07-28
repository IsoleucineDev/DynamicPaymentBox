import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePowerSync } from '@powersync/react';
import type { Tarea } from '../../dominio/entidades';
import { useSesion } from '../../roles/SesionContexto';
import { useRolActual } from '../../roles/useRolActual';
import { completarTareaLocal } from '../../sync/escrituraLocal';
import { useProductosConSaldo } from '../pos/useProductosConSaldo';
import { PantallaTareas } from './PantallaTareas';
import { useTareas } from './useTareas';
import { useUsuarios } from './useUsuarios';

vi.mock('@powersync/react', () => ({ usePowerSync: vi.fn() }));
vi.mock('../../roles/SesionContexto', () => ({ useSesion: vi.fn() }));
vi.mock('../../roles/useRolActual', () => ({ useRolActual: vi.fn() }));
vi.mock('../../sync/escrituraLocal', () => ({
  completarTareaLocal: vi.fn(),
  crearTareaLocal: vi.fn(),
}));
vi.mock('../pos/useProductosConSaldo', () => ({ useProductosConSaldo: vi.fn() }));
vi.mock('./useTareas', () => ({ useTareas: vi.fn() }));
vi.mock('./useUsuarios', () => ({ useUsuarios: vi.fn() }));

const TAREA_PROPIA: Tarea = {
  id: 'tarea-1',
  tipo: 'operativa',
  descripcion: 'Llamar al cliente',
  sku: null,
  pedidoId: null,
  asignadoA: 'usuario-1',
  asignadoPor: 'usuario-jefa',
  fecha: '2026-08-01',
  completada: false,
  completadaEn: null,
};

const TAREA_DE_OTRO: Tarea = { ...TAREA_PROPIA, id: 'tarea-2', asignadoA: 'usuario-2' };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(usePowerSync).mockReturnValue({} as never);
  vi.mocked(useSesion).mockReturnValue({
    sesion: { user: { id: 'usuario-1', email: 'cajero@tienda.com' } },
    cargando: false,
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
  } as never);
  vi.mocked(useProductosConSaldo).mockReturnValue({ productos: [], cargando: false });
  vi.mocked(useUsuarios).mockReturnValue({
    usuarios: [
      { id: 'usuario-1', nombre: 'Cajero Uno', rol: 'cajero', activo: true },
      { id: 'usuario-2', nombre: 'Cajero Dos', rol: 'cajero', activo: true },
    ],
    cargando: false,
  });
});

describe('PantallaTareas', () => {
  it('un cajero solo ve sus tareas y no tiene botón de crear ni el toggle de equipo', () => {
    vi.mocked(useRolActual).mockReturnValue({
      usuario: { id: 'usuario-1', nombre: 'Cajero Uno', rol: 'cajero', activo: true },
      cargando: false,
    });
    vi.mocked(useTareas).mockReturnValue({ tareas: [TAREA_PROPIA, TAREA_DE_OTRO], cargando: false });
    render(<PantallaTareas />);

    expect(screen.getByText('Llamar al cliente')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nueva tarea/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Ver de todo el equipo')).not.toBeInTheDocument();
  });

  it('la jefa puede activar "ver de todo el equipo" y ve las tareas de todos', async () => {
    vi.mocked(useRolActual).mockReturnValue({
      usuario: { id: 'usuario-jefa', nombre: 'La Jefa', rol: 'jefa', activo: true },
      cargando: false,
    });
    vi.mocked(useSesion).mockReturnValue({
      sesion: { user: { id: 'usuario-jefa', email: 'jefa@tienda.com' } },
      cargando: false,
      iniciarSesion: vi.fn(),
      cerrarSesion: vi.fn(),
    } as never);
    vi.mocked(useTareas).mockReturnValue({ tareas: [TAREA_PROPIA, TAREA_DE_OTRO], cargando: false });
    const usuario = userEvent.setup();
    render(<PantallaTareas />);

    expect(screen.getByRole('button', { name: /Nueva tarea/i })).toBeInTheDocument();
    expect(screen.queryByText('Llamar al cliente')).not.toBeInTheDocument(); // asignada a otro, no a la jefa

    await usuario.click(screen.getByLabelText('Ver de todo el equipo'));
    expect(screen.getAllByText('Llamar al cliente')).toHaveLength(2);
  });

  it('completar una tarea llama a completarTareaLocal', async () => {
    vi.mocked(useRolActual).mockReturnValue({
      usuario: { id: 'usuario-1', nombre: 'Cajero Uno', rol: 'cajero', activo: true },
      cargando: false,
    });
    vi.mocked(useTareas).mockReturnValue({ tareas: [TAREA_PROPIA], cargando: false });
    const usuario = userEvent.setup();
    render(<PantallaTareas />);

    await usuario.click(screen.getByRole('button', { name: 'Completar' }));
    await waitFor(() => expect(completarTareaLocal).toHaveBeenCalledWith({}, 'tarea-1'));
  });
});
