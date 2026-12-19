import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export interface PosSucursalConfig {
  idSucursal: number;
  sucursal: string;
  direccion: string | null;
  telefono: string | null;
  manejaIva: number | boolean;
  calculaIvaPos?: number | boolean;
  imprimeTicket: number | boolean;
  bloqueoStock: string | null;
}

export interface PosPromocion {
  id: number;
  idProducto: number;
  idSucursal: number | null;
  descripcion: string;
  tipo: 'fijo' | 'porcentaje' | 'mayoreo' | 'oferta_dinamica';
  valor: number;
  cantidad_compra: number | null;
  cantidad_gratis: number | null;
  fecha_inicio: string;
  fecha_fin: string;
}

export interface PosPrecioCliente {
  id: number;
  idCliente: number;
  idProducto: number;
  idSucursal: number | null;
  tipo_ajuste: 'fijo' | 'descuento_porcentaje' | 'aumento_porcentaje' | 'descuento_fijo' | 'aumento_fijo' | string;
  valor_ajuste: number;
  precio_especial: number;
}

export interface PosStockUpdate {
  id: number;
  cantidad: number;
  stock_disponible: number;
}

export interface PosClienteUpdate {
  id: number;
  limite_credito: number;
  saldo_pendiente: number;
  credito_disponible: number;
}

export interface PosPrecioCalculado {
  precioBase: number;
  precio: number;
  subtotal: number;
  promocion: string;
  aplicaPromocion: boolean;
}

export interface PosInitPayload {
  sucursal: PosSucursalConfig | null;
  caja: { id: number; caja: string; estatus_predeterminado: number } | null;
  productos: any[];
  productos_rapidos: any[];
  categorias?: any[];
  promociones: PosPromocion[];
  precios_cliente: PosPrecioCliente[];
  clientes: any[];
  canales_venta: any[];
  ordenes_pendientes: any[];
  server_time?: string;
}

@Injectable({
  providedIn: 'root'
})
export class PosCacheService {
  private apiUrl = environment.urlApi;

  // Índices en memoria RAM para resolución O(1)
  private productosById = new Map<number, any>();
  private clientesById = new Map<number, any>();
  private promocionesByProducto = new Map<number, PosPromocion[]>();
  private preciosClienteSucursal = new Map<string, PosPrecioCliente>();
  private preciosClienteGlobal = new Map<string, PosPrecioCliente>();

  public loaded = false;
  public lastLoadedAt: Date | null = null;

  constructor(private http: HttpClient) {}

  private getAuthHeaders(): HttpHeaders {
    const token = localStorage.getItem('userToken');
    return new HttpHeaders().set('Authorization', `Bearer ${token}`);
  }

  /**
   * Devuelve la fecha local del equipo en formato YYYY-MM-DD (sin conversión a UTC).
   */
  private getFechaLocalISO(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * Carga todo el catálogo del POS en 1 sola petición y construye los índices en memoria RAM.
   */
  initPos(idSucursal: number, idCaja?: number | null): Observable<{ success: boolean; data: PosInitPayload; message?: string }> {
    let params = new HttpParams().set('fecha', this.getFechaLocalISO());
    if (idCaja) {
      params = params.set('idCaja', idCaja.toString());
    }

    return this.http
      .get<{ success: boolean; data: PosInitPayload; message?: string }>(
        `${this.apiUrl}pos/init/${idSucursal}`,
        { headers: this.getAuthHeaders(), params }
      )
      .pipe(
        tap((res) => {
          if (res && res.success && res.data) {
            this.hydrate(res.data);
          }
        })
      );
  }

  /**
   * Consulta ligera que trae únicamente las órdenes pendientes (estatus = 2).
   */
  obtenerOrdenesPendientes(idSucursal: number): Observable<{ success: boolean; data: any[]; message?: string }> {
    return this.http.get<{ success: boolean; data: any[]; message?: string }>(
      `${this.apiUrl}pos/ordenes-pendientes/${idSucursal}`,
      { headers: this.getAuthHeaders() }
    );
  }

  /**
   * Limpia la caché en RAM (se llama al salir del POS para asegurar recarga al volver a entrar).
   */
  clear(): void {
    this.productosById.clear();
    this.clientesById.clear();
    this.promocionesByProducto.clear();
    this.preciosClienteSucursal.clear();
    this.preciosClienteGlobal.clear();
    this.loaded = false;
    this.lastLoadedAt = null;
  }

  private hydrate(data: PosInitPayload): void {
    this.clear();

    for (const prod of data.productos || []) {
      this.productosById.set(Number(prod.id), prod);
    }

    for (const cli of data.clientes || []) {
      this.clientesById.set(Number(cli.id), cli);
    }

    for (const promo of data.promociones || []) {
      const pid = Number(promo.idProducto);
      const list = this.promocionesByProducto.get(pid) || [];
      list.push(promo);
      this.promocionesByProducto.set(pid, list);
    }

    for (const pc of data.precios_cliente || []) {
      const key = `${Number(pc.idCliente)}:${Number(pc.idProducto)}`;
      if (pc.idSucursal !== null && pc.idSucursal !== undefined) {
        this.preciosClienteSucursal.set(key, pc);
      } else {
        this.preciosClienteGlobal.set(key, pc);
      }
    }

    this.loaded = true;
    this.lastLoadedAt = new Date();
  }

  getProducto(idProducto: number): any | undefined {
    return this.productosById.get(Number(idProducto));
  }

  getPrecioBase(idProducto: number): number {
    const prod = this.productosById.get(Number(idProducto));
    return prod ? Number(prod.precio) || 0 : 0;
  }

  getCliente(idCliente: number): any | undefined {
    return this.clientesById.get(Number(idCliente));
  }

  /**
   * Actualiza en RAM el stock real devuelto por el backend tras una venta o entrega.
   */
  aplicarStockActualizado(
    updates: PosStockUpdate[],
    productos: any[],
    productosRapidos: any[],
    isDisabledFn: (item: any) => boolean
  ): void {
    if (!updates || updates.length === 0) return;

    const mapUpdates = new Map<number, PosStockUpdate>();
    for (const u of updates) {
      mapUpdates.set(Number(u.id), u);
      const cached = this.productosById.get(Number(u.id));
      if (cached) {
        cached.cantidad = Number(u.cantidad);
        cached.stock_disponible = Number(u.stock_disponible);
        cached.disabled = isDisabledFn(cached);
      }
    }

    for (const p of productos) {
      const u = mapUpdates.get(Number(p.id));
      if (u) {
        p.cantidad = Number(u.cantidad);
        p.stock_disponible = Number(u.stock_disponible);
        p.disabled = isDisabledFn(p);
      }
    }

    for (const pr of productosRapidos) {
      const u = mapUpdates.get(Number(pr.id));
      if (u) {
        pr.cantidad = Number(u.cantidad);
        pr.stock_disponible = Number(u.stock_disponible);
        pr.disabled = isDisabledFn(pr);
      }
    }
  }

  /**
   * Actualiza en RAM la línea de crédito de un cliente tras venta a crédito o abono.
   */
  aplicarClienteActualizado(update: PosClienteUpdate | null | undefined, clientes: any[]): any | null {
    if (!update) return null;
    const id = Number(update.id);

    const cached = this.clientesById.get(id);
    if (cached) {
      cached.limite_credito = Number(update.limite_credito);
      cached.saldo_pendiente = Number(update.saldo_pendiente);
      cached.credito_disponible = Number(update.credito_disponible);
    }

    const inList = clientes.find(c => Number(c.id) === id);
    if (inList) {
      inList.limite_credito = Number(update.limite_credito);
      inList.saldo_pendiente = Number(update.saldo_pendiente);
      inList.credito_disponible = Number(update.credito_disponible);
    }

    return inList || cached || null;
  }

  /**
   * Actualiza en RAM los datos fiscales de un cliente tras timbrar y guardar sus datos en POS.
   */
  actualizarDatosFiscalesCliente(
    idCliente: number,
    datos: {
      rfc?: string | null;
      razon_social?: string | null;
      codigo_postal?: string | null;
      regimen_fiscal?: string | null;
      uso_cfdi?: string | null;
      email?: string | null;
    },
    clientes: any[]
  ): any | null {
    const id = Number(idCliente);
    if (!id || id === 1) return null;

    const applyFields = (target: any) => {
      if (!target) return;
      if (datos.rfc !== undefined) target.rfc = datos.rfc;
      if (datos.razon_social !== undefined) target.razon_social = datos.razon_social;
      if (datos.codigo_postal !== undefined) target.codigo_postal = datos.codigo_postal;
      if (datos.regimen_fiscal !== undefined) target.regimen_fiscal = datos.regimen_fiscal;
      if (datos.uso_cfdi !== undefined) target.uso_cfdi = datos.uso_cfdi;
      if (datos.email) target.email = datos.email;
    };

    const cached = this.clientesById.get(id);
    applyFields(cached);

    const inList = clientes.find(c => Number(c.id) === id);
    applyFields(inList);

    return inList || cached || null;
  }

  /**
   * Motor local de precios y promociones (0 peticiones HTTP).
   * Replica exactamente la lógica de PreciosController::obtenerPrecioFinal y validarPromocionDinamica.
   */
  calcularPrecioItem(
    idProducto: number,
    idSucursal: number,
    idCliente: number | null,
    cantidad: number
  ): PosPrecioCalculado {
    const pid = Number(idProducto);
    const sid = Number(idSucursal);
    const cant = Number(cantidad) || 0;
    const precioBase = this.getPrecioBase(pid);

    // 1. Precio especial por cliente (prioridad: sucursal específica > global)
    const precioEspecial = idCliente ? this.calcularPrecioEspecial(Number(idCliente), pid, precioBase) : null;
    const precioInicial = precioEspecial !== null ? precioEspecial : precioBase;

    // 2. Promoción activa aplicable (prioridad: sucursal específica > global, luego mayor cantidad_compra)
    const promocion = this.obtenerPromocionActiva(pid, sid, cant);

    let precioFinal = precioInicial;
    let promocionDescripcion = '';
    let aplicaPromocion = false;
    let subtotal = cant * precioFinal;

    if (promocion) {
      switch (promocion.tipo) {
        case 'fijo':
          aplicaPromocion = true;
          promocionDescripcion = promocion.descripcion;
          precioFinal = Number(promocion.valor);
          subtotal = cant * precioFinal;
          break;

        case 'porcentaje':
          aplicaPromocion = true;
          promocionDescripcion = promocion.descripcion;
          precioFinal = precioFinal - (precioFinal * (Number(promocion.valor) / 100));
          subtotal = cant * precioFinal;
          break;

        case 'mayoreo':
          if (cant >= (Number(promocion.cantidad_compra) || 1)) {
            aplicaPromocion = true;
            promocionDescripcion = promocion.descripcion;
            precioFinal = Number(promocion.valor);
            subtotal = cant * precioFinal;
          }
          break;

        case 'oferta_dinamica': {
          const cantCompra = Number(promocion.cantidad_compra) || 0;
          const cantGratis = Number(promocion.cantidad_gratis) || 0;
          if (cantCompra > 0 && cant >= cantCompra) {
            const vecesPromocion = Math.floor(cant / cantCompra);
            const cantidadGratis = vecesPromocion * cantGratis;
            aplicaPromocion = true;
            promocionDescripcion = promocion.descripcion;
            subtotal = (cant - cantidadGratis) * precioBase;
          }
          break;
        }
      }
    } else if (precioEspecial !== null) {
      aplicaPromocion = true;
      promocionDescripcion = 'Precio especial a cliente';
      subtotal = cant * precioFinal;
    }

    return {
      precioBase,
      precio: precioFinal,
      subtotal,
      promocion: promocionDescripcion,
      aplicaPromocion
    };
  }

  private calcularPrecioEspecial(idCliente: number, idProducto: number, precioBase: number): number | null {
    const key = `${idCliente}:${idProducto}`;
    const pc = this.preciosClienteSucursal.get(key) || this.preciosClienteGlobal.get(key);
    if (!pc) {
      return null;
    }

    const valorAjuste = Number(pc.valor_ajuste) || 0;
    switch (pc.tipo_ajuste) {
      case 'fijo':
        return valorAjuste;
      case 'descuento_porcentaje':
        return Math.max(0, precioBase - (precioBase * (valorAjuste / 100)));
      case 'aumento_porcentaje':
        return precioBase + (precioBase * (valorAjuste / 100));
      case 'descuento_fijo':
        return Math.max(0, precioBase - valorAjuste);
      case 'aumento_fijo':
        return precioBase + valorAjuste;
      default:
        return Number(pc.precio_especial) || 0;
    }
  }

  private obtenerPromocionActiva(idProducto: number, idSucursal: number, cantidadComprada: number): PosPromocion | null {
    const promos = this.promocionesByProducto.get(idProducto);
    if (!promos || promos.length === 0) {
      return null;
    }

    const hoyLocal = this.getFechaLocalISO();

    const aplicables = promos.filter((p) => {
      if (p.idSucursal !== null && p.idSucursal !== undefined && Number(p.idSucursal) !== idSucursal) {
        return false;
      }
      if (p.fecha_inicio && p.fecha_inicio.slice(0, 10) > hoyLocal) {
        return false;
      }
      if (p.fecha_fin && p.fecha_fin.slice(0, 10) < hoyLocal) {
        return false;
      }
      if (p.tipo === 'mayoreo' || p.tipo === 'oferta_dinamica') {
        const minCompra = Number(p.cantidad_compra) || 1;
        if (cantidadComprada < minCompra) {
          return false;
        }
      }
      return true;
    });

    if (aplicables.length === 0) {
      return null;
    }

    aplicables.sort((a, b) => {
      const prioSucA = a.idSucursal !== null && a.idSucursal !== undefined ? 1 : 0;
      const prioSucB = b.idSucursal !== null && b.idSucursal !== undefined ? 1 : 0;
      if (prioSucB !== prioSucA) {
        return prioSucB - prioSucA;
      }
      const volA = Number(a.cantidad_compra) || 0;
      const volB = Number(b.cantidad_compra) || 0;
      return volB - volA;
    });

    return aplicables[0];
  }
}
