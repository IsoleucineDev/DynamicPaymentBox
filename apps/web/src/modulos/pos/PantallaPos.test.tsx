import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { useStatus, usePowerSync } from '@powersync/react';
import { useSesion } from '../../roles/SesionContexto';
import { escribirVentaLocal } from '../../sync/escrituraLocal';
import type { FilaMovimiento } from '../../sync/mapeo';
import { PantallaPos } from './PantallaPos';
import type { ProductoConSaldo } from './useProductosConSaldo';
import { useProductosConSaldo } from './useProductosConSaldo';

vi.mock('@powersync/react', () => ({
  usePowerSync: vi.fn(),
  useStatus: vi.fn(),
}));
vi.mock('../../roles/SesionContexto', () => ({ useSesion: vi.fn() }));
vi.mock('../../sync/escrituraLocal', () => ({ escribirVentaLocal: vi.fn() }));
vi.mock('./useProductosConSaldo', () => ({ useProductosConSaldo: vi.fn() }));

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

function mockearDb(filas: FilaMovimiento[] = []) {
  const db = { getAll: vi.fn().mockResolvedValue(filas) };
  vi.mocked(usePowerSync).mockReturnValue(db as never);
  return db;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useSesion).mockReturnValue({
    sesion: { user: { id: 'usuario-1', email: 'cajero@tienda.com' } },
    cargando: false,
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
  } as never);
  vi.mocked(useStatus).mockReturnValue({ connected: true } as never);
  vi.mocked(escribirVentaLocal).mockResolvedValue(undefined);
  mockearDb([]);
});

describe('PantallaPos', () => {
  it('muestra "Cargando catálogo…" mientras cargan los productos', () => {
    vi.mocked(useProductosConSaldo).mockReturnValue({ productos: [], cargando: true });
    render(<PantallaPos />);
    expect(screen.getByText('Cargando catálogo…')).toBeInTheDocument();
  });

  it('filtra el catálogo por nombre', async () => {
    const otro: ProductoConSaldo = {
      producto: { ...PLAYERA.producto, sku: 'DEMO-002', nombre: 'Pantalón' },
      saldo: { ...PLAYERA.saldo, sku: 'DEMO-002' },
    };
    vi.mocked(useProductosConSaldo).mockReturnValue({ productos: [PLAYERA, otro], cargando: false });
    const usuario = userEvent.setup();
    render(<PantallaPos />);

    await usuario.type(screen.getByPlaceholderText('Buscar por nombre o SKU…'), 'Panta');
    expect(screen.queryByRole('button', { name: /Playera/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pantalón/i })).toBeInTheDocument();
  });

  it('un producto sin stock aparece deshabilitado y no se puede agregar', () => {
    const sinStock: ProductoConSaldo = {
      producto: PLAYERA.producto,
      saldo: { ...PLAYERA.saldo, stockDisponible: 0 },
    };
    vi.mocked(useProductosConSaldo).mockReturnValue({ productos: [sinStock], cargando: false });
    render(<PantallaPos />);
    expect(screen.getByRole('button', { name: /Playera/i })).toBeDisabled();
  });

  it('agregar un producto lo manda al ticket, y cobrar en efectivo escribe la venta y muestra el recibo', async () => {
    vi.mocked(useProductosConSaldo).mockReturnValue({ productos: [PLAYERA], cargando: false });
    // El ledger real tiene que respaldar los 5 disponibles que ya reporta
    // useProductosConSaldo, si no crearTicketVenta rechaza por falta de stock.
    mockearDb([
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
    ]);
    const usuario = userEvent.setup();
    render(<PantallaPos />);

    await usuario.click(screen.getByRole('button', { name: /Playera/i }));
    expect(screen.getByText('1 artículo')).toBeInTheDocument();

    await usuario.type(screen.getByLabelText('Recibí $'), '100');
    await usuario.click(screen.getByRole('button', { name: /cobrar/i }));

    await waitFor(() => expect(escribirVentaLocal).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Sistema de Cobro')).toBeInTheDocument();
    expect(screen.getByText('Playera × 1')).toBeInTheDocument();
  });

  it('si el saldo real es menor al del carrito, muestra el error de dominio', async () => {
    vi.mocked(useProductosConSaldo).mockReturnValue({ productos: [PLAYERA], cargando: false });
    // El catálogo local todavía "ve" 5 disponibles, pero el ledger real (lo
    // que se lee justo al confirmar) ya refleja que se vendieron los 5 —
    // simula una lectura local desactualizada frente al saldo real.
    mockearDb([
      {
        id: 'm1',
        sku: 'DEMO-001',
        tipo_movimiento: 'VENTA',
        cantidad: 5,
        timestamp: new Date().toISOString(),
        usuario_id: 'usuario-1',
        origen: 'cloud',
        referencia_id: null,
        venta_id: null,
        precio_unitario: 100,
      },
    ]);
    const usuario = userEvent.setup();
    render(<PantallaPos />);

    await usuario.click(screen.getByRole('button', { name: /Playera/i }));
    await usuario.type(screen.getByLabelText('Recibí $'), '100');
    await usuario.click(screen.getByRole('button', { name: /cobrar/i }));

    await waitFor(() =>
      expect(screen.getByText(/Stock insuficiente/i)).toBeInTheDocument(),
    );
    expect(escribirVentaLocal).not.toHaveBeenCalled();
  });
});
