import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePowerSync, useStatus } from '@powersync/react';
import { useSesion } from '../../roles/SesionContexto';
import { crearProveedorLocal, escribirPedidoLocal } from '../../sync/escrituraLocal';
import type { ProductoConSaldo } from '../pos/useProductosConSaldo';
import { useProductosConSaldo } from '../pos/useProductosConSaldo';
import { FormularioPedido } from './FormularioPedido';
import { useProveedores } from './useProveedores';

vi.mock('@powersync/react', () => ({ usePowerSync: vi.fn(), useStatus: vi.fn() }));
vi.mock('../../roles/SesionContexto', () => ({ useSesion: vi.fn() }));
vi.mock('../../sync/escrituraLocal', () => ({
  crearProveedorLocal: vi.fn(),
  escribirPedidoLocal: vi.fn(),
}));
vi.mock('../pos/useProductosConSaldo', () => ({ useProductosConSaldo: vi.fn() }));
vi.mock('./useProveedores', () => ({ useProveedores: vi.fn() }));

const PLAYERA: ProductoConSaldo = {
  producto: {
    sku: 'DEMO-001',
    nombre: 'Playera',
    precio: 100,
    descripcion: null,
    categoria: null,
    fotoUrl: null,
    stockMinimo: 2,
    activo: true,
  },
  saldo: { sku: 'DEMO-001', stockDisponible: 5, enPedido: 0, apartado: 0 },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(usePowerSync).mockReturnValue({} as never);
  vi.mocked(useStatus).mockReturnValue({ connected: true } as never);
  vi.mocked(useSesion).mockReturnValue({
    sesion: { user: { id: 'usuario-1', email: 'jefa@tienda.com' } },
    cargando: false,
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
  } as never);
  vi.mocked(useProductosConSaldo).mockReturnValue({ productos: [PLAYERA], cargando: false });
  vi.mocked(useProveedores).mockReturnValue({ proveedores: [], cargando: false });
  vi.mocked(crearProveedorLocal).mockResolvedValue(undefined);
  vi.mocked(escribirPedidoLocal).mockResolvedValue(undefined);
});

describe('FormularioPedido', () => {
  it('elige producto, crea un proveedor nuevo inline y crea el pedido', async () => {
    const onCreado = vi.fn();
    const usuario = userEvent.setup();
    render(<FormularioPedido onCancelar={vi.fn()} onCreado={onCreado} />);

    await usuario.type(screen.getByPlaceholderText('Buscar producto…'), 'Playera');
    await usuario.click(screen.getByRole('button', { name: /Playera/i }));

    await usuario.type(screen.getByPlaceholderText('Buscar o crear proveedor…'), 'Textiles');
    await usuario.click(screen.getByRole('button', { name: /Crear proveedor "Textiles"/i }));
    await usuario.click(screen.getByRole('button', { name: /Guardar proveedor/i }));

    await waitFor(() => expect(crearProveedorLocal).toHaveBeenCalledTimes(1));
    expect(vi.mocked(crearProveedorLocal).mock.calls[0][1]).toMatchObject({ nombre: 'Textiles' });

    await usuario.click(screen.getByRole('button', { name: 'Crear pedido' }));

    await waitFor(() => expect(escribirPedidoLocal).toHaveBeenCalledTimes(1));
    expect(onCreado).toHaveBeenCalledTimes(1);
  });

  it('el botón de crear pedido está deshabilitado sin producto ni proveedor', () => {
    render(<FormularioPedido onCancelar={vi.fn()} onCreado={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Crear pedido' })).toBeDisabled();
  });
});
