import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePowerSync } from '@powersync/react';
import type { PedidoProveedor } from '../../dominio/entidades';
import { confirmarLlegadaPedidoLocal } from '../../sync/escrituraLocal';
import type { ProductoConSaldo } from '../pos/useProductosConSaldo';
import { useProductosConSaldo } from '../pos/useProductosConSaldo';
import { PantallaPedidos } from './PantallaPedidos';
import { usePedidos } from './usePedidos';
import { useProveedores } from './useProveedores';

vi.mock('@powersync/react', () => ({ usePowerSync: vi.fn() }));
vi.mock('../../sync/escrituraLocal', () => ({ confirmarLlegadaPedidoLocal: vi.fn() }));
vi.mock('../pos/useProductosConSaldo', () => ({ useProductosConSaldo: vi.fn() }));
vi.mock('./usePedidos', () => ({ usePedidos: vi.fn() }));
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
  saldo: { sku: 'DEMO-001', stockDisponible: 5, enPedido: 20, apartado: 0 },
};

const PEDIDO_PENDIENTE: PedidoProveedor = {
  id: 'pedido-1',
  sku: 'DEMO-001',
  proveedorId: 'proveedor-1',
  cantidadEsperada: 20,
  fechaEstimadaLlegada: null,
  estado: 'pendiente',
  cantidadRecibida: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(usePowerSync).mockReturnValue({} as never);
  vi.mocked(useProductosConSaldo).mockReturnValue({ productos: [PLAYERA], cargando: false });
  vi.mocked(useProveedores).mockReturnValue({
    proveedores: [{ id: 'proveedor-1', nombre: 'Textiles del Norte', contacto: null }],
    cargando: false,
  });
});

describe('PantallaPedidos', () => {
  it('confirmar llegada por la cantidad completa no muestra aviso', async () => {
    vi.mocked(usePedidos).mockReturnValue({ pedidos: [PEDIDO_PENDIENTE], cargando: false });
    const usuario = userEvent.setup();
    render(<PantallaPedidos />);

    expect(
      screen.queryByText(/se cerrará como recibido aunque falte mercancía/i),
    ).not.toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: /Confirmar llegada/i }));
    await waitFor(() =>
      expect(confirmarLlegadaPedidoLocal).toHaveBeenCalledWith({}, 'pedido-1', 20),
    );
  });

  it('bajar la cantidad recibida muestra el aviso de cierre parcial y se manda esa cantidad', async () => {
    vi.mocked(usePedidos).mockReturnValue({ pedidos: [PEDIDO_PENDIENTE], cargando: false });
    const usuario = userEvent.setup();
    render(<PantallaPedidos />);

    const input = screen.getByLabelText('Cantidad recibida');
    await usuario.clear(input);
    await usuario.type(input, '12');

    expect(screen.getByText(/se cerrará como recibido aunque falte mercancía/i)).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: /Confirmar llegada/i }));
    await waitFor(() =>
      expect(confirmarLlegadaPedidoLocal).toHaveBeenCalledWith({}, 'pedido-1', 12),
    );
  });

  it('filtra por defecto a pendientes/en tránsito; "ver todos" muestra el resto', async () => {
    const recibido: PedidoProveedor = { ...PEDIDO_PENDIENTE, id: 'pedido-2', estado: 'recibido' };
    vi.mocked(usePedidos).mockReturnValue({ pedidos: [PEDIDO_PENDIENTE, recibido], cargando: false });
    const usuario = userEvent.setup();
    render(<PantallaPedidos />);

    expect(screen.getAllByText(/Playera × 20/)).toHaveLength(1);

    await usuario.click(screen.getByLabelText('Ver todos'));
    expect(screen.getAllByText(/Playera × 20/)).toHaveLength(2);
  });
});
