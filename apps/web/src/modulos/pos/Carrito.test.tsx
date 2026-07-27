import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Carrito } from './Carrito';
import type { ArticuloCarrito } from './tipos';

const ITEMS: ArticuloCarrito[] = [{ sku: 'DEMO-001', nombre: 'Playera', precio: 100, cantidad: 2 }];

function propsBase(overrides: Partial<React.ComponentProps<typeof Carrito>> = {}) {
  return {
    items: [] as ArticuloCarrito[],
    metodoPago: 'efectivo' as const,
    total: 0,
    montoRecibido: null,
    error: null,
    procesando: false,
    onCambiarMetodoPago: vi.fn(),
    onCambiarMontoRecibido: vi.fn(),
    onCambiarCantidad: vi.fn(),
    onQuitar: vi.fn(),
    onConfirmar: vi.fn(),
    ...overrides,
  };
}

describe('Carrito', () => {
  it('muestra el mensaje de carrito vacío sin artículos', () => {
    render(<Carrito {...propsBase()} />);
    expect(screen.getByText('Agrega productos para empezar la venta.')).toBeInTheDocument();
  });

  it('renderiza los artículos con su subtotal', () => {
    render(<Carrito {...propsBase({ items: ITEMS, total: 200 })} />);
    const fila = screen.getByText('Playera').closest('li')!;
    expect(within(fila).getByText('$200.00')).toBeInTheDocument();
  });

  it('los botones +/- llaman a onCambiarCantidad', async () => {
    const onCambiarCantidad = vi.fn();
    const usuario = userEvent.setup();
    render(<Carrito {...propsBase({ items: ITEMS, total: 200, onCambiarCantidad })} />);

    await usuario.click(screen.getByLabelText('Agregar una unidad de Playera'));
    expect(onCambiarCantidad).toHaveBeenCalledWith('DEMO-001', 3);

    await usuario.click(screen.getByLabelText('Quitar una unidad de Playera'));
    expect(onCambiarCantidad).toHaveBeenCalledWith('DEMO-001', 1);
  });

  it('el botón × llama a onQuitar', async () => {
    const onQuitar = vi.fn();
    const usuario = userEvent.setup();
    render(<Carrito {...propsBase({ items: ITEMS, total: 200, onQuitar })} />);

    await usuario.click(screen.getByLabelText('Quitar Playera del ticket'));
    expect(onQuitar).toHaveBeenCalledWith('DEMO-001');
  });

  it('el botón de cobrar está deshabilitado sin artículos', () => {
    render(<Carrito {...propsBase()} />);
    expect(screen.getByRole('button', { name: /cobrar/i })).toBeDisabled();
  });

  it('efectivo con monto insuficiente muestra "Falta" y deshabilita cobrar', () => {
    render(<Carrito {...propsBase({ items: ITEMS, total: 200, montoRecibido: 150 })} />);
    expect(screen.getByText('Falta $50.00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cobrar/i })).toBeDisabled();
  });

  it('efectivo con monto suficiente muestra el cambio y habilita cobrar', () => {
    render(<Carrito {...propsBase({ items: ITEMS, total: 200, montoRecibido: 250 })} />);
    expect(screen.getByText('Cambio: $50.00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cobrar/i })).toBeEnabled();
  });

  it('con tarjeta no muestra el input de efectivo', () => {
    render(<Carrito {...propsBase({ items: ITEMS, total: 200, metodoPago: 'tarjeta' })} />);
    expect(screen.queryByLabelText('Recibí $')).not.toBeInTheDocument();
  });

  it('muestra el mensaje de error cuando se provee', () => {
    render(<Carrito {...propsBase({ error: 'No hay stock suficiente.' })} />);
    expect(screen.getByText('No hay stock suficiente.')).toBeInTheDocument();
  });
});
