// Conector personalizado: en vez de escribir directo a Postgres (el patrón
// que usa el demo oficial de PowerSync+Supabase con supabase-js), uploadData()
// llama a nuestra API de FastAPI para que la máquina de estados (Fase 1) y el
// candado por SKU (Fase 2) sigan validando también las escrituras que llegan
// offline. Ver la conversación de arquitectura de la Fase 3 para el porqué.

import type {
  AbstractPowerSyncDatabase,
  CrudEntry,
  PowerSyncBackendConnector,
  PowerSyncCredentials,
} from '@powersync/web';
import { UpdateType } from '@powersync/web';
import { ErrorApi, llamarApi } from './apiCliente';

// El origen lo decide el registro que se está subiendo (guardado tal cual
// se creó localmente), no el momento en que se procesa la cola de subida
// (que puede ser mucho después, y no refleja si hubo conexión al crear el
// registro). Solo está disponible en operaciones PUT: PATCH solo manda las
// columnas que cambiaron (típicamente 'estado'), así que para
// liquidar/cancelar/vencer/confirmar-llegada no hay de dónde sacarlo — se
// deja el default de apiCliente ahí, es un detalle de auditoría, no algo de
// lo que dependa la lógica de negocio.
function origenDe(opData: Record<string, unknown> | undefined): 'local' | 'cloud' | undefined {
  return opData?.origen === 'cloud' ? 'cloud' : opData?.origen === 'local' ? 'local' : undefined;
}

// Códigos que indican que la operación es inválida de forma permanente (no
// un problema transitorio de red) — reintentarla no la va a arreglar. Es la
// regla "CONFLICTO_PENDIENTE" del diseño original: como ya no hay un nodo
// local que "gane" automáticamente (ver decisión de arquitectura de la Fase
// 3), la segunda escritura que choca se descarta del reintento automático y
// se registra para que un empleado la resuelva a mano con el cliente.
const CODIGOS_RECHAZO_PERMANENTE = new Set([400, 403, 404, 409, 422]);

export interface CredencialesConector {
  token: string;
}

export type ObtenerCredenciales = () => Promise<CredencialesConector | null>;

export class Conector implements PowerSyncBackendConnector {
  private readonly powersyncUrl: string;
  private readonly obtenerCredenciales: ObtenerCredenciales;

  constructor(powersyncUrl: string, obtenerCredenciales: ObtenerCredenciales) {
    this.powersyncUrl = powersyncUrl;
    this.obtenerCredenciales = obtenerCredenciales;
  }

  async fetchCredentials(): Promise<PowerSyncCredentials | null> {
    const credenciales = await this.obtenerCredenciales();
    if (!credenciales) return null;
    return { endpoint: this.powersyncUrl, token: credenciales.token };
  }

  async uploadData(database: AbstractPowerSyncDatabase): Promise<void> {
    const transaccion = await database.getNextCrudTransaction();
    if (!transaccion) return;

    const credenciales = await this.obtenerCredenciales();
    if (!credenciales) {
      throw new Error('No hay sesión activa: no se pueden subir los cambios pendientes.');
    }
    const { token } = credenciales;

    const porTabla = new Map<string, CrudEntry[]>();
    for (const op of transaccion.crud) {
      const lista = porTabla.get(op.table) ?? [];
      lista.push(op);
      porTabla.set(op.table, lista);
    }

    try {
      // Tablas "dueñas" de la acción de negocio: si aparecen, mandan ellas y
      // se ignoran los movimientos_inventario que las acompañan en la misma
      // transacción local — son un efecto secundario que el backend vuelve
      // a generar del lado del servidor (con su propio id, ya coordinado
      // con el de la fila dueña vía movimiento_id/id explícitos).
      const ventas = porTabla.get('ventas');
      const apartados = porTabla.get('apartados');
      const pedidos = porTabla.get('pedidos_proveedor');
      const productos = porTabla.get('productos');
      const clientes = porTabla.get('clientes');
      const proveedores = porTabla.get('proveedores');
      const tareas = porTabla.get('tareas');
      const movimientos = porTabla.get('movimientos_inventario');

      if (ventas) {
        await this.procesarVentas(ventas, movimientos ?? [], token);
      } else if (apartados) {
        await this.procesarApartados(apartados, movimientos ?? [], token);
      } else if (pedidos) {
        await this.procesarPedidos(pedidos, movimientos ?? [], token);
      } else if (productos) {
        await this.procesarProductos(productos, token);
      } else if (clientes) {
        await this.procesarClientes(clientes, token);
      } else if (proveedores) {
        await this.procesarProveedores(proveedores, token);
      } else if (tareas) {
        await this.procesarTareas(tareas, token);
      } else if (movimientos) {
        await this.procesarMovimientos(movimientos, token);
      }

      await transaccion.complete();
    } catch (error) {
      if (error instanceof ErrorApi && CODIGOS_RECHAZO_PERMANENTE.has(error.status)) {
        await this.registrarConflicto(transaccion.crud, error, token);
        await transaccion.complete(); // se descarta: reintentarla no cambia nada
        return;
      }
      throw error; // error transitorio (red, 5xx) — el SDK reintenta solo
    }
  }

  private async registrarConflicto(crud: CrudEntry[], error: ErrorApi, token: string) {
    const primera = crud[0];
    try {
      await llamarApi('/conflictos', {
        token,
        cuerpo: {
          tabla: primera?.table ?? 'desconocida',
          operacion: primera?.op ?? 'desconocida',
          datos: primera?.opData ?? null,
          motivo: error.message,
        },
      });
    } catch {
      // Si ni siquiera se pudo registrar el conflicto (ej. seguimos sin red
      // en este instante), no hay nada más que hacer aquí: la transacción ya
      // se descartó y el motivo queda solo en el log de consola del cliente.
      console.error('No se pudo registrar el conflicto pendiente:', error.message);
    }
  }

  private async procesarVentas(ops: CrudEntry[], movimientos: CrudEntry[], token: string) {
    for (const op of ops) {
      if (op.op !== UpdateType.PUT) continue; // un ticket ya cerrado no se actualiza

      const lineas = movimientos.filter(
        (m) => m.op === UpdateType.PUT && m.opData?.venta_id === op.id,
      );
      await llamarApi('/ventas', {
        token,
        origen: origenDe(op.opData),
        cuerpo: {
          id: op.id,
          metodo_pago: op.opData?.metodo_pago,
          items: lineas.map((linea) => ({
            sku: linea.opData?.sku,
            cantidad: Number(linea.opData?.cantidad),
            precio_unitario: Number(linea.opData?.precio_unitario),
            movimiento_id: linea.id,
          })),
        },
      });
    }
  }

  private async procesarApartados(ops: CrudEntry[], movimientos: CrudEntry[], token: string) {
    const rutaPorEstado: Record<string, string> = {
      liquidado: 'liquidar',
      cancelado: 'cancelar',
      vencido: 'vencer',
    };

    for (const op of ops) {
      if (op.op === UpdateType.PUT) {
        // El movimiento RESERVA_APARTADO que acompaña la creación se enlaza
        // por referencia_id (no venta_id, que es solo de tickets de
        // mostrador) — se lo mandamos al backend para que reutilice ese id
        // en vez de generar uno nuevo (ver dominio/maquinaEstados.ts).
        const movimiento = movimientos.find(
          (m) => m.op === UpdateType.PUT && m.opData?.referencia_id === op.id,
        );
        await llamarApi('/apartados', {
          token,
          origen: origenDe(op.opData),
          cuerpo: {
            id: op.id,
            sku: op.opData?.sku,
            cliente_id: op.opData?.cliente_id,
            cantidad: Number(op.opData?.cantidad),
            anticipo_pagado: Number(op.opData?.anticipo_pagado),
            monto_total: Number(op.opData?.monto_total),
            fecha_limite: op.opData?.fecha_limite ?? null,
            movimiento_id: movimiento?.id ?? null,
          },
        });
      } else if (op.op === UpdateType.PATCH) {
        const estado = op.opData?.estado;
        const accion = typeof estado === 'string' ? rutaPorEstado[estado] : undefined;
        if (!accion) continue;
        await llamarApi(`/apartados/${op.id}/${accion}`, { token });
      }
    }
  }

  private async procesarPedidos(ops: CrudEntry[], movimientos: CrudEntry[], token: string) {
    for (const op of ops) {
      if (op.op === UpdateType.PUT) {
        const movimiento = movimientos.find(
          (m) => m.op === UpdateType.PUT && m.opData?.referencia_id === op.id,
        );
        await llamarApi('/pedidos', {
          token,
          origen: origenDe(op.opData),
          cuerpo: {
            id: op.id,
            sku: op.opData?.sku,
            proveedor_id: op.opData?.proveedor_id,
            cantidad_esperada: Number(op.opData?.cantidad_esperada),
            fecha_estimada_llegada: op.opData?.fecha_estimada_llegada ?? null,
            movimiento_id: movimiento?.id ?? null,
          },
        });
      } else if (op.op === UpdateType.PATCH && op.opData?.estado === 'recibido') {
        const cantidadRecibida = op.opData?.cantidad_recibida;
        await llamarApi(`/pedidos/${op.id}/confirmar-llegada`, {
          token,
          cuerpo: {
            cantidad_recibida: cantidadRecibida != null ? Number(cantidadRecibida) : null,
          },
        });
      }
    }
  }

  private async procesarProductos(ops: CrudEntry[], token: string) {
    for (const op of ops) {
      if (op.op !== UpdateType.PUT) continue; // la actualización de un producto existente llega en Fase 4
      await llamarApi('/productos', {
        token,
        cuerpo: {
          sku: op.opData?.sku,
          nombre: op.opData?.nombre,
          precio: Number(op.opData?.precio),
          descripcion: op.opData?.descripcion ?? null,
          categoria: op.opData?.categoria ?? null,
          foto_url: op.opData?.foto_url ?? null,
          stock_minimo: Number(op.opData?.stock_minimo ?? 0),
        },
      });
    }
  }

  private async procesarClientes(ops: CrudEntry[], token: string) {
    for (const op of ops) {
      if (op.op !== UpdateType.PUT) continue; // alta rápida, no hay edición de clientes todavía
      await llamarApi('/clientes', {
        token,
        cuerpo: {
          id: op.id,
          nombre: op.opData?.nombre,
          telefono: op.opData?.telefono ?? null,
        },
      });
    }
  }

  private async procesarProveedores(ops: CrudEntry[], token: string) {
    for (const op of ops) {
      if (op.op !== UpdateType.PUT) continue; // alta rápida, no hay edición de proveedores todavía
      await llamarApi('/proveedores', {
        token,
        cuerpo: {
          id: op.id,
          nombre: op.opData?.nombre,
          contacto: op.opData?.contacto ?? null,
        },
      });
    }
  }

  private async procesarTareas(ops: CrudEntry[], token: string) {
    for (const op of ops) {
      if (op.op === UpdateType.PUT) {
        await llamarApi('/tareas', {
          token,
          cuerpo: {
            id: op.id,
            tipo: op.opData?.tipo,
            descripcion: op.opData?.descripcion,
            sku: op.opData?.sku ?? null,
            pedido_id: op.opData?.pedido_id ?? null,
            asignado_a: op.opData?.asignado_a,
            fecha: op.opData?.fecha,
          },
        });
      } else if (op.op === UpdateType.PATCH && op.opData?.completada === 1) {
        await llamarApi(`/tareas/${op.id}/completar`, { token });
      }
    }
  }

  private async procesarMovimientos(ops: CrudEntry[], token: string) {
    // Si movimientos_inventario aparece solo (sin ventas/apartados/pedidos
    // en la misma transacción), lo único que puede ser es un AJUSTE — las
    // VENTA directas siempre vienen dentro de un ticket (procesarVentas), y
    // COMPRA/LLEGADA_PEDIDO/RESERVA_APARTADO/LIBERACION_APARTADO/la VENTA que
    // liquida un apartado siempre vienen acompañadas de la fila de
    // apartados/pedidos_proveedor que las origina.
    for (const op of ops) {
      if (op.op !== UpdateType.PUT) continue; // el ledger es append-only, nunca se actualiza/borra
      if (op.opData?.tipo_movimiento !== 'AJUSTE') continue;

      await llamarApi('/inventario/ajustes', {
        token,
        origen: origenDe(op.opData),
        cuerpo: {
          sku: op.opData?.sku,
          cantidad: Number(op.opData?.cantidad),
          movimiento_id: op.id,
        },
      });
    }
  }
}
