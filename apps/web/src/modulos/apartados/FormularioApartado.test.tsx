import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePowerSync, useStatus } from '@powersync/react';
import { useSesion } from '../../roles/SesionContexto';
import { crearClienteLocal, escribirApartadoLocal } from '../../sync/escrituraLocal';
import type { ProductoConSaldo } from '../pos/useProductosConSaldo';
import { useProductosConSaldo } from '../pos/useProductosConSaldo';
import { FormularioApartado } from './FormularioApartado';
import { useClientes } from './useClientes';

vi.mock('@powersync/react', () => ({ usePowerSync: vi.fn(), useStatus: vi.fn() }));
vi.mock('../../roles/SesionContexto', () => ({ useSesion: vi.fn() }));
vi.mock('../../sync/escrituraLocal', () => ({
  crearClienteLocal: vi.fn(),
  escribirApartadoLocal: vi.fn(),
}));
vi.mock('../pos/useProductosConSaldo', () => ({ useProductosConSaldo: vi.fn() }));
vi.mock('./useClientes', () => ({ useClientes: vi.fn() }));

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
  // El ledger real tiene que respaldar el saldo que ya reporta
  // useProductosConSaldo (5 disponibles de DEMO-001), si no crearApartado
  // rechaza por falta de stock al confirmar.
  vi.mocked(usePowerSync).mockReturnValue({
    getAll: vi.fn().mockResolvedValue([
      {
        id: 'm0',
        sku: 'DEMO-001',
        tipo_movimiento: 'AJUSTE',
        cantidad: 5,
        timestamp: new Date().toISOString(),
        usuario_id: 'usuario-1',
        origen: 'cloud',
        referencia_id: null,
        venta_id: null,
        precio_unitario: null,
      },
    ]),
  } as never);
  vi.mocked(useStatus).mockReturnValue({ connected: true } as never);
  vi.mocked(useSesion).mockReturnValue({
    sesion: { user: { id: 'usuario-1', email: 'cajero@tienda.com' } },
    cargando: false,
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
  } as never);
  vi.mocked(useProductosConSaldo).mockReturnValue({ productos: [PLAYERA], cargando: false });
  vi.mocked(useClientes).mockReturnValue({ clientes: [], cargando: false });
  vi.mocked(crearClienteLocal).mockResolvedValue(undefined);
  vi.mocked(escribirApartadoLocal).mockResolvedValue(undefined);
});

describe('FormularioApartado', () => {
  it('elige producto, crea un cliente nuevo inline y crea el apartado', async () => {
    const onCreado = vi.fn();
    const usuario = userEvent.setup();
    render(<FormularioApartado onCancelar={vi.fn()} onCreado={onCreado} />);

    await usuario.type(screen.getByPlaceholderText('Buscar producto…'), 'Playera');
    await usuario.click(screen.getByRole('button', { name: /Playera/i }));

    await usuario.type(screen.getByPlaceholderText('Buscar o crear cliente…'), 'María');
    await usuario.click(screen.getByRole('button', { name: /Crear cliente "María"/i }));
    await usuario.click(screen.getByRole('button', { name: /Guardar cliente/i }));

    await waitFor(() => expect(crearClienteLocal).toHaveBeenCalledTimes(1));
    expect(vi.mocked(crearClienteLocal).mock.calls[0][1]).toMatchObject({ nombre: 'María' });

    // Cantidad se queda en el default (1): $100 de monto total, y $60 de
    // anticipo cubre de sobra el mínimo de 30%.
    await usuario.type(screen.getByLabelText('Anticipo pagado'), '60');

    await usuario.click(screen.getByRole('button', { name: /Crear apartado/i }));

    await waitFor(() => expect(escribirApartadoLocal).toHaveBeenCalledTimes(1));
    expect(onCreado).toHaveBeenCalledTimes(1);
  });

  it('rechaza un anticipo menor al mínimo y no escribe nada', async () => {
    const usuario = userEvent.setup();
    vi.mocked(useClientes).mockReturnValue({
      clientes: [{ id: 'cliente-1', nombre: 'Ana', telefono: null }],
      cargando: false,
    });
    render(<FormularioApartado onCancelar={vi.fn()} onCreado={vi.fn()} />);

    await usuario.type(screen.getByPlaceholderText('Buscar producto…'), 'Playera');
    await usuario.click(screen.getByRole('button', { name: /Playera/i }));
    await usuario.type(screen.getByPlaceholderText('Buscar o crear cliente…'), 'Ana');
    await usuario.click(screen.getByRole('button', { name: 'Ana' }));

    await usuario.type(screen.getByLabelText('Anticipo pagado'), '10');
    await usuario.click(screen.getByRole('button', { name: /Crear apartado/i }));

    await waitFor(() => expect(screen.getByText(/menor al mínimo requerido/i)).toBeInTheDocument());
    expect(escribirApartadoLocal).not.toHaveBeenCalled();
  });
});
