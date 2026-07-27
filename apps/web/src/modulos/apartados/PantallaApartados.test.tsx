import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePowerSync } from '@powersync/react';
import type { Apartado } from '../../dominio/entidades';
import { actualizarEstadoApartadoLocal } from '../../sync/escrituraLocal';
import type { ProductoConSaldo } from '../pos/useProductosConSaldo';
import { useProductosConSaldo } from '../pos/useProductosConSaldo';
import { PantallaApartados } from './PantallaApartados';
import { useApartados } from './useApartados';
import { useClientes } from './useClientes';

vi.mock('@powersync/react', () => ({ usePowerSync: vi.fn() }));
vi.mock('../../sync/escrituraLocal', () => ({ actualizarEstadoApartadoLocal: vi.fn() }));
vi.mock('../pos/useProductosConSaldo', () => ({ useProductosConSaldo: vi.fn() }));
vi.mock('./useApartados', () => ({ useApartados: vi.fn() }));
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
  saldo: { sku: 'DEMO-001', stockDisponible: 5, enPedido: 0, apartado: 3 },
};

const APARTADO_ACTIVO: Apartado = {
  id: 'apartado-1',
  sku: 'DEMO-001',
  clienteId: 'cliente-1',
  cantidad: 3,
  anticipoPagado: 30,
  montoTotal: 300,
  fechaLimite: '2026-08-10',
  estado: 'activo',
};

const APARTADO_LIQUIDADO: Apartado = { ...APARTADO_ACTIVO, id: 'apartado-2', estado: 'liquidado' };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(usePowerSync).mockReturnValue({} as never);
  vi.mocked(useProductosConSaldo).mockReturnValue({ productos: [PLAYERA], cargando: false });
  vi.mocked(useClientes).mockReturnValue({
    clientes: [{ id: 'cliente-1', nombre: 'Ana', telefono: null }],
    cargando: false,
  });
});

describe('PantallaApartados', () => {
  it('muestra un mensaje cuando no hay apartados', () => {
    vi.mocked(useApartados).mockReturnValue({ apartados: [], cargando: false });
    render(<PantallaApartados />);
    expect(screen.getByText('No hay apartados para mostrar.')).toBeInTheDocument();
  });

  it('por defecto solo muestra los activos; "ver todos" muestra el resto', async () => {
    vi.mocked(useApartados).mockReturnValue({
      apartados: [APARTADO_ACTIVO, APARTADO_LIQUIDADO],
      cargando: false,
    });
    const usuario = userEvent.setup();
    render(<PantallaApartados />);

    expect(screen.getByText('Ana · vence 2026-08-10 · Activo')).toBeInTheDocument();
    expect(screen.queryByText(/Liquidado/)).not.toBeInTheDocument();

    await usuario.click(screen.getByLabelText('Ver todos'));
    expect(screen.getByText('Ana · vence 2026-08-10 · Liquidado')).toBeInTheDocument();
  });

  it('liquidar y cancelar llaman a actualizarEstadoApartadoLocal con el estado correcto', async () => {
    vi.mocked(useApartados).mockReturnValue({ apartados: [APARTADO_ACTIVO], cargando: false });
    const usuario = userEvent.setup();
    render(<PantallaApartados />);

    const fila = screen.getByText('Playera × 3').closest('li')!;
    await usuario.click(within(fila).getByRole('button', { name: 'Liquidar' }));
    await waitFor(() =>
      expect(actualizarEstadoApartadoLocal).toHaveBeenCalledWith({}, 'apartado-1', 'liquidado'),
    );

    await usuario.click(within(fila).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() =>
      expect(actualizarEstadoApartadoLocal).toHaveBeenCalledWith({}, 'apartado-1', 'cancelado'),
    );
  });
});
