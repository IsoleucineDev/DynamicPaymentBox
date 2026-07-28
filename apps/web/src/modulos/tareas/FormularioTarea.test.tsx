import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePowerSync } from '@powersync/react';
import { useSesion } from '../../roles/SesionContexto';
import { crearTareaLocal } from '../../sync/escrituraLocal';
import { useProductosConSaldo } from '../pos/useProductosConSaldo';
import { FormularioTarea } from './FormularioTarea';
import { useUsuarios } from './useUsuarios';

vi.mock('@powersync/react', () => ({ usePowerSync: vi.fn() }));
vi.mock('../../roles/SesionContexto', () => ({ useSesion: vi.fn() }));
vi.mock('../../sync/escrituraLocal', () => ({ crearTareaLocal: vi.fn() }));
vi.mock('../pos/useProductosConSaldo', () => ({ useProductosConSaldo: vi.fn() }));
vi.mock('./useUsuarios', () => ({ useUsuarios: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(usePowerSync).mockReturnValue({} as never);
  vi.mocked(useSesion).mockReturnValue({
    sesion: { user: { id: 'usuario-jefa', email: 'jefa@tienda.com' } },
    cargando: false,
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
  } as never);
  vi.mocked(useProductosConSaldo).mockReturnValue({ productos: [], cargando: false });
  vi.mocked(useUsuarios).mockReturnValue({
    usuarios: [{ id: 'usuario-1', nombre: 'Cajero Uno', rol: 'cajero', activo: true }],
    cargando: false,
  });
  vi.mocked(crearTareaLocal).mockResolvedValue(undefined);
});

describe('FormularioTarea', () => {
  it('el botón de crear está deshabilitado sin descripción ni asignado', () => {
    render(<FormularioTarea onCancelar={vi.fn()} onCreada={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Crear tarea' })).toBeDisabled();
  });

  it('crea la tarea con los datos del formulario', async () => {
    const onCreada = vi.fn();
    const usuario = userEvent.setup();
    render(<FormularioTarea onCancelar={vi.fn()} onCreada={onCreada} />);

    await usuario.type(screen.getByLabelText('Descripción'), 'Surtir el aparador');
    await usuario.selectOptions(screen.getByLabelText('Asignado a'), 'usuario-1');
    await usuario.click(screen.getByRole('button', { name: 'Inventario' }));

    await usuario.click(screen.getByRole('button', { name: 'Crear tarea' }));

    await waitFor(() => expect(crearTareaLocal).toHaveBeenCalledTimes(1));
    const tareaCreada = vi.mocked(crearTareaLocal).mock.calls[0][1];
    expect(tareaCreada).toMatchObject({
      tipo: 'inventario',
      descripcion: 'Surtir el aparador',
      asignadoA: 'usuario-1',
      asignadoPor: 'usuario-jefa',
      completada: false,
    });
    expect(onCreada).toHaveBeenCalledTimes(1);
  });
});
