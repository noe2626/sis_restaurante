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
  alcance: 'producto' | 'categoria';
  idProducto: number | null;
  idCategoria: number | null;
  idSucursal: number | null;
  descripcion: string;
  tipo: 'fijo' | 'descuento_fijo' | 'porcentaje' | 'mayoreo' | 'oferta_dinamica' | 'regalo';
  valor: number;
  cantidad_compra: number | null;
  cantidad_gratis: number | null;
  idProductoRegalo: number | null;
  producto_regalo_nombre?: string | null;
  producto_regalo_unidad?: string | null;
  sin_vigencia: boolean;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  dias_semana: string | null;
  hora_inicio: string | null;
  hora_fin: string | null;
}

export interface PosPrecioCliente {
  id: number;
  idCliente: number;
  alcance: 'producto' | 'categoria' | 'todo';
  idProducto: number | null;
  idCategoria: number | null;
  idSucursal: number | null;
  tipo_ajuste: 'fijo' | 'descuento_porcentaje' | 'aumento_porcentaje' | 'descuento_fijo' | 'aumento_fijo' | string;
  valor_ajuste: number;
  precio_especial: number;
  cantidad_minima: number | null;
  sin_vigencia: boolean;
  fecha_inicio: string | null;
  fecha_fin: string | null;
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

export interface OpcionesRecalculoPromos {
  regalosOmitidos?: Set<number>;
  subcuentaActivaIdx?: number;
  esComandero?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class PosCacheService {
  private apiUrl = environment.urlApi;

  // Índices en memoria RAM para resolución O(1)
  private productosById = new Map<number, any>();
  private clientesById = new Map<number, any>();
  private promocionesTodas: PosPromocion[] = [];
  private promocionesByProducto = new Map<number, PosPromocion[]>();
  private promocionesByCategoria = new Map<number, PosPromocion[]>();
  private preciosClienteByCliente = new Map<number, PosPrecioCliente[]>();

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

  private getHoraLocalHMS(): string {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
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
    this.promocionesTodas = [];
    this.promocionesByProducto.clear();
    this.promocionesByCategoria.clear();
    this.preciosClienteByCliente.clear();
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

    this.promocionesTodas = (data.promociones || []).map((p: any) => ({
      ...p,
      alcance: p.alcance === 'categoria' ? 'categoria' : 'producto',
      idProducto: p.idProducto !== null && p.idProducto !== undefined ? Number(p.idProducto) : null,
      idCategoria: p.idCategoria !== null && p.idCategoria !== undefined ? Number(p.idCategoria) : null,
      idSucursal: p.idSucursal !== null && p.idSucursal !== undefined ? Number(p.idSucursal) : null,
      idProductoRegalo: p.idProductoRegalo !== null && p.idProductoRegalo !== undefined ? Number(p.idProductoRegalo) : null,
      sin_vigencia: !!p.sin_vigencia,
    }));

    for (const promo of this.promocionesTodas) {
      if (promo.alcance === 'categoria' && promo.idCategoria) {
        const list = this.promocionesByCategoria.get(promo.idCategoria) || [];
        list.push(promo);
        this.promocionesByCategoria.set(promo.idCategoria, list);
      } else if (promo.idProducto) {
        const list = this.promocionesByProducto.get(promo.idProducto) || [];
        list.push(promo);
        this.promocionesByProducto.set(promo.idProducto, list);
      }
    }

    for (const pcRaw of data.precios_cliente || []) {
      const pc: PosPrecioCliente = {
        ...pcRaw,
        idCliente: Number(pcRaw.idCliente),
        alcance: (pcRaw.alcance === 'categoria' || pcRaw.alcance === 'todo') ? pcRaw.alcance : 'producto',
        idProducto: pcRaw.idProducto !== null && pcRaw.idProducto !== undefined ? Number(pcRaw.idProducto) : null,
        idCategoria: pcRaw.idCategoria !== null && pcRaw.idCategoria !== undefined ? Number(pcRaw.idCategoria) : null,
        idSucursal: pcRaw.idSucursal !== null && pcRaw.idSucursal !== undefined ? Number(pcRaw.idSucursal) : null,
        cantidad_minima: pcRaw.cantidad_minima !== null && pcRaw.cantidad_minima !== undefined ? Number(pcRaw.cantidad_minima) : null,
        sin_vigencia: pcRaw.sin_vigencia !== false,
      };
      const list = this.preciosClienteByCliente.get(pc.idCliente) || [];
      list.push(pc);
      this.preciosClienteByCliente.set(pc.idCliente, list);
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
   * Verifica en tiempo real si una promoción es vigente para la sucursal, fecha, día de la semana y horario actual.
   */
  private esPromocionVigenteAhora(p: PosPromocion, idSucursal: number, hoyLocal: string, diaSemana: string, horaActual: string): boolean {
    if (p.idSucursal !== null && p.idSucursal !== undefined && Number(p.idSucursal) !== idSucursal) {
      return false;
    }
    if (!p.sin_vigencia) {
      if (p.fecha_inicio && p.fecha_inicio.slice(0, 10) > hoyLocal) {
        return false;
      }
      if (p.fecha_fin && p.fecha_fin.slice(0, 10) < hoyLocal) {
        return false;
      }
    }
    if (p.dias_semana) {
      const dias = p.dias_semana.split(',').map(d => d.trim());
      if (!dias.includes(diaSemana)) {
        return false;
      }
    }
    if (p.hora_inicio && p.hora_fin) {
      const hIni = p.hora_inicio.length === 5 ? `${p.hora_inicio}:00` : p.hora_inicio;
      const hFin = p.hora_fin.length === 5 ? `${p.hora_fin}:00` : p.hora_fin;
      if (hIni <= hFin) {
        if (horaActual < hIni || horaActual > hFin) {
          return false;
        }
      } else {
        // Rango nocturno que cruza medianoche
        if (horaActual < hIni && horaActual > hFin) {
          return false;
        }
      }
    }
    return true;
  }

  /**
   * Calcula el precio unitario efectivo de una promoción de precio/descuento o dinámica para comparar cuál conviene más.
   */
  private calcularPrecioEfectivoPromo(promo: PosPromocion, precioInicial: number, precioBase: number, cantEvaluada: number): number {
    switch (promo.tipo) {
      case 'fijo':
      case 'mayoreo':
        return Math.max(0, Number(promo.valor) || 0);
      case 'descuento_fijo':
        return Math.max(0, precioInicial - (Number(promo.valor) || 0));
      case 'porcentaje':
        return Math.max(0, precioInicial - (precioInicial * ((Number(promo.valor) || 0) / 100)));
      case 'oferta_dinamica': {
        const lleva = Number(promo.cantidad_compra) || 0;
        const gratis = Number(promo.cantidad_gratis) || 0;
        if (lleva >= 2 && gratis >= 1 && gratis < lleva && cantEvaluada >= lleva) {
          const veces = Math.floor(cantEvaluada / lleva);
          const cantGratis = veces * gratis;
          return ((cantEvaluada - cantGratis) * precioBase) / cantEvaluada;
        }
        return precioInicial;
      }
      default:
        return precioInicial;
    }
  }

  /**
   * Obtiene la mejor promoción de precio/descuento/dinámica aplicable a un producto dada la cantidad del producto y de su categoría.
   */
  private obtenerMejorPromoPrecio(
    idProducto: number,
    idCategoria: number | null,
    idSucursal: number,
    cantProducto: number,
    cantCategoria: number,
    precioInicial: number,
    precioBase: number,
    hoyLocal: string,
    diaSemana: string,
    horaActual: string
  ): PosPromocion | null {
    const candidatas: Array<{ promo: PosPromocion; cantGrupo: number; precioEfectivo: number }> = [];

    const evaluarLista = (lista: PosPromocion[] | undefined, cantGrupo: number) => {
      if (!lista || lista.length === 0) return;
      for (const p of lista) {
        if (p.tipo === 'regalo') continue;
        if (!this.esPromocionVigenteAhora(p, idSucursal, hoyLocal, diaSemana, horaActual)) continue;
        const minCompra = Number(p.cantidad_compra) || 1;
        if (p.tipo === 'oferta_dinamica') {
          const gratis = Number(p.cantidad_gratis) || 0;
          if (minCompra < 2 || gratis < 1 || gratis >= minCompra) continue;
        }
        if (cantGrupo < minCompra) continue;

        const precioEfectivo = this.calcularPrecioEfectivoPromo(p, precioInicial, precioBase, cantGrupo);
        candidatas.push({ promo: p, cantGrupo, precioEfectivo });
      }
    };

    evaluarLista(this.promocionesByProducto.get(idProducto), cantProducto);
    if (idCategoria) {
      evaluarLista(this.promocionesByCategoria.get(idCategoria), cantCategoria);
    }

    if (candidatas.length === 0) return null;

    // Prioridad: sucursal específica > global, producto > categoría, mejor precio efectivo (más barato para el cliente), mayor volumen
    candidatas.sort((a, b) => {
      const sucA = a.promo.idSucursal !== null ? 1 : 0;
      const sucB = b.promo.idSucursal !== null ? 1 : 0;
      if (sucB !== sucA) return sucB - sucA;

      const alcA = a.promo.alcance === 'producto' ? 1 : 0;
      const alcB = b.promo.alcance === 'producto' ? 1 : 0;
      if (alcB !== alcA) return alcB - alcA;

      if (Math.abs(a.precioEfectivo - b.precioEfectivo) > 0.005) {
        return a.precioEfectivo - b.precioEfectivo;
      }

      const volA = Number(a.promo.cantidad_compra) || 1;
      const volB = Number(b.promo.cantidad_compra) || 1;
      return volB - volA;
    });

    return candidatas[0].promo;
  }

  /**
   * Motor local para 1 artículo aislado (útil para previsualizaciones rápidas).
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
    const prod = this.getProducto(pid);
    const idCategoria = prod?.idCategoria ? Number(prod.idCategoria) : null;
    const precioBase = this.getPrecioBase(pid);

    const hoyLocal = this.getFechaLocalISO();
    const diaSemana = String(new Date().getDay());
    const horaActual = this.getHoraLocalHMS();

    const precioEspecial = idCliente
      ? this.calcularPrecioEspecial(Number(idCliente), pid, idCategoria, sid, cant, cant, cant, precioBase, hoyLocal)
      : null;
    const precioInicial = precioEspecial !== null ? precioEspecial : precioBase;

    const promocion = this.obtenerMejorPromoPrecio(
      pid,
      idCategoria,
      sid,
      cant,
      cant,
      precioInicial,
      precioBase,
      hoyLocal,
      diaSemana,
      horaActual
    );

    let precioFinal = precioInicial;
    let promocionDescripcion = '';
    let aplicaPromocion = false;
    let subtotal = round2(cant * precioFinal);

    if (promocion) {
      if (promocion.tipo === 'oferta_dinamica') {
        const lleva = Number(promocion.cantidad_compra) || 0;
        const gratis = Number(promocion.cantidad_gratis) || 0;
        const veces = lleva >= 2 ? Math.floor(cant / lleva) : 0;
        const cantGratis = veces * gratis;
        const subPromo = round2(Math.max(0, cant - cantGratis) * precioBase);
        if (precioEspecial === null || subPromo < subtotal) {
          aplicaPromocion = true;
          promocionDescripcion = promocion.descripcion;
          precioFinal = precioBase;
          subtotal = subPromo;
        } else {
          aplicaPromocion = true;
          promocionDescripcion = 'Precio especial a cliente';
        }
      } else {
        const precioPromo = round2(this.calcularPrecioEfectivoPromo(promocion, precioInicial, precioBase, cant));
        if (precioEspecial === null || precioPromo < precioInicial) {
          aplicaPromocion = true;
          promocionDescripcion = promocion.descripcion;
          precioFinal = precioPromo;
          subtotal = round2(cant * precioFinal);
        } else {
          aplicaPromocion = true;
          promocionDescripcion = 'Precio especial a cliente';
          precioFinal = round2(precioInicial);
          subtotal = round2(cant * precioFinal);
        }
      }
    } else if (precioEspecial !== null) {
      aplicaPromocion = true;
      promocionDescripcion = 'Precio especial a cliente';
      precioFinal = round2(precioInicial);
      subtotal = round2(cant * precioFinal);
    }

    return {
      precioBase,
      precio: precioFinal,
      subtotal,
      promocion: promocionDescripcion,
      aplicaPromocion
    };
  }

  /**
   * Motor completo de promociones sobre TODO el carrito / ronda:
   * 1) Acumula cantidades de productos repetidos en líneas distintas (ej. notas diferentes) y por categoría.
   * 2) Evalúa precios, descuentos por cantidad, 2x1/3x2 (repartiendo piezas gratis entre líneas) y mejor precio vs cliente.
   * 3) Sincroniza automáticamente las líneas de Producto de Regalo (ej. compra 2 Pollos -> 1 Hamburguesa gratis a $0.00).
   */
  aplicarPromocionesACarrito(
    carrito: any[],
    idSucursal: number,
    idCliente: number | null,
    opciones: OpcionesRecalculoPromos = {}
  ): void {
    const sid = Number(idSucursal);
    const hoyLocal = this.getFechaLocalISO();
    const diaSemana = String(new Date().getDay());
    const horaActual = this.getHoraLocalHMS();
    const regalosOmitidos = opciones.regalosOmitidos || new Set<number>();

    // 1. Acumular cantidades de productos regulares (no regalo) por producto, categoría y carrito total
    const qtyPorProducto = new Map<number, number>();
    const qtyPorCategoria = new Map<number, number>();
    let qtyTotalCarrito = 0;

    for (const item of carrito) {
      if (item.esRegaloPromo) continue;
      const pid = Number(item.id);
      const cant = Math.max(0, Number(item.cantidad) || 0);
      qtyTotalCarrito += cant;
      qtyPorProducto.set(pid, (qtyPorProducto.get(pid) || 0) + cant);

      const prod = this.getProducto(pid);
      const cid = prod?.idCategoria ? Number(prod.idCategoria) : (item.idCategoria ? Number(item.idCategoria) : null);
      if (cid) {
        qtyPorCategoria.set(cid, (qtyPorCategoria.get(cid) || 0) + cant);
      }
    }

    // 2. Evaluar promociones de precio/descuento y agrupar las dinámicas (2x1 / 3x2) para repartir piezas gratis entre líneas
    const gruposDinamicos = new Map<string, { promo: PosPromocion; items: Array<{ item: any; precioBase: number; precioInicial: number; precioEspecial: number | null }> }>();

    for (const item of carrito) {
      if (item.esRegaloPromo) continue;
      const cant = Math.max(0, Number(item.cantidad) || 0);

      if (item.precioAutorizado) {
        item.subtotal = round2(cant * (Number(item.precio) || 0));
        continue;
      }

      const pid = Number(item.id);
      const prod = this.getProducto(pid);
      const cid = prod?.idCategoria ? Number(prod.idCategoria) : (item.idCategoria ? Number(item.idCategoria) : null);
      const precioBase = this.getPrecioBase(pid) || Number(item.precio_base) || Number(item.precio) || 0;
      const cantProdTotal = qtyPorProducto.get(pid) || cant;
      const cantCatTotal = cid ? (qtyPorCategoria.get(cid) || cant) : cant;
      const precioEspecial = idCliente
        ? this.calcularPrecioEspecial(Number(idCliente), pid, cid, sid, cantProdTotal, cantCatTotal, qtyTotalCarrito, precioBase, hoyLocal)
        : null;
      const precioInicial = precioEspecial !== null ? precioEspecial : precioBase;

      const promo = this.obtenerMejorPromoPrecio(
        pid,
        cid,
        sid,
        cantProdTotal,
        cantCatTotal,
        precioInicial,
        precioBase,
        hoyLocal,
        diaSemana,
        horaActual
      );

      item.precio_base = precioBase;
      item.piezasGratis = 0;
      item.subtotalSinPromo = round2(cant * precioBase);

      if (promo && promo.tipo === 'oferta_dinamica') {
        const groupKey = promo.alcance === 'categoria'
          ? `promo:${promo.id}:cat:${cid}`
          : `promo:${promo.id}:prod:${pid}`;
        if (!gruposDinamicos.has(groupKey)) {
          gruposDinamicos.set(groupKey, { promo, items: [] });
        }
        gruposDinamicos.get(groupKey)!.items.push({ item, precioBase, precioInicial, precioEspecial });
      } else if (promo) {
        const precioPromo = round2(this.calcularPrecioEfectivoPromo(promo, precioInicial, precioBase, promo.alcance === 'categoria' ? cantCatTotal : cantProdTotal));
        if (precioEspecial === null || precioPromo < precioInicial) {
          item.precio = precioPromo;
          item.promocion = promo.descripcion;
          item.subtotal = round2(cant * precioPromo);
        } else {
          item.precio = round2(precioInicial);
          item.promocion = 'Precio especial a cliente';
          item.subtotal = round2(cant * item.precio);
        }
      } else if (precioEspecial !== null) {
        item.precio = round2(precioInicial);
        item.promocion = 'Precio especial a cliente';
        item.subtotal = round2(cant * item.precio);
      } else {
        item.precio = round2(precioBase);
        item.promocion = '';
        item.subtotal = round2(cant * item.precio);
      }
    }

    // 2b. Repartir piezas gratis de grupos dinámicos (2x1 / 3x2):
    //     - Si todos tienen el mismo precio base (mismo producto en varias líneas), reparto proporcional equitativo.
    //     - Si es categoría con precios distintos, aplicar piezas gratis primero a los de menor precio.
    for (const [, grupo] of gruposDinamicos) {
      const { promo, items } = grupo;
      const lleva = Number(promo.cantidad_compra) || 0;
      const gratisPorBloque = Number(promo.cantidad_gratis) || 0;
      const totalUnidades = items.reduce((acc, e) => acc + Math.max(0, Number(e.item.cantidad) || 0), 0);
      const veces = lleva >= 2 ? Math.floor(totalUnidades / lleva) : 0;
      const totalPiezasGratis = veces * gratisPorBloque;

      const mismoPrecio = items.every(e => Math.abs(e.precioBase - items[0].precioBase) < 0.005);
      const asignacion = new Map<any, number>();

      if (mismoPrecio && totalUnidades > 0) {
        let repartidas = 0;
        const fracciones: Array<{ entry: any; frac: number; idx: number }> = [];

        items.forEach((entry, idx) => {
          const cantLinea = Math.max(0, Number(entry.item.cantidad) || 0);
          const cuotaExacta = (cantLinea / totalUnidades) * totalPiezasGratis;
          const entera = Math.min(Math.floor(cantLinea), Math.floor(cuotaExacta));
          asignacion.set(entry, entera);
          repartidas += entera;
          fracciones.push({ entry, frac: cuotaExacta - entera, idx });
        });

        let sobrantes = totalPiezasGratis - repartidas;
        // Desempate hacia las líneas más abajo para lectura natural (ej. 1 pagado arriba, 1 gratis abajo)
        fracciones.sort((a, b) => (Math.abs(b.frac - a.frac) > 0.0001 ? b.frac - a.frac : b.idx - a.idx));
        for (const f of fracciones) {
          if (sobrantes <= 0) break;
          const cantLinea = Math.max(0, Number(f.entry.item.cantidad) || 0);
          const actual = asignacion.get(f.entry) || 0;
          if (cantLinea - actual >= 1) {
            asignacion.set(f.entry, actual + 1);
            sobrantes--;
          }
        }
      } else {
        let restantes = totalPiezasGratis;
        const ordenados = [...items].sort((a, b) => a.precioBase - b.precioBase);
        for (const entry of ordenados) {
          const cantLinea = Math.max(0, Number(entry.item.cantidad) || 0);
          const gratisEnLinea = Math.min(cantLinea, restantes);
          asignacion.set(entry, gratisEnLinea);
          restantes = Math.max(0, restantes - gratisEnLinea);
        }
      }

      for (const entry of items) {
        const cantLinea = Math.max(0, Number(entry.item.cantidad) || 0);
        const gratisEnLinea = asignacion.get(entry) || 0;
        const subPromo = round2(Math.max(0, cantLinea - gratisEnLinea) * entry.precioBase);
        const subEspecial = round2(cantLinea * entry.precioInicial);

        if (entry.precioEspecial === null || subPromo <= subEspecial) {
          entry.item.precio = round2(entry.precioBase);
          entry.item.subtotal = subPromo;
          entry.item.piezasGratis = gratisEnLinea;
          entry.item.promocion = gratisEnLinea > 0
            ? `${promo.descripcion} (${gratisEnLinea} gratis)`
            : promo.descripcion;
        } else {
          entry.item.precio = round2(entry.precioInicial);
          entry.item.subtotal = subEspecial;
          entry.item.piezasGratis = 0;
          entry.item.promocion = 'Precio especial a cliente';
        }
      }
    }

    // 3. Sincronizar promociones de Producto de Regalo ('regalo')
    const regalosVigentes = this.promocionesTodas.filter(
      (p) => p.tipo === 'regalo' && !!p.idProductoRegalo && this.esPromocionVigenteAhora(p, sid, hoyLocal, diaSemana, horaActual)
    );

    const regalosActivosIds = new Set<number>();

    for (const promo of regalosVigentes) {
      const totalTrigger = promo.alcance === 'categoria' && promo.idCategoria
        ? (qtyPorCategoria.get(promo.idCategoria) || 0)
        : (promo.idProducto ? (qtyPorProducto.get(promo.idProducto) || 0) : 0);

      const minCompra = Math.max(1, Number(promo.cantidad_compra) || 1);
      const cantGratisBloque = Math.max(1, Number(promo.cantidad_gratis) || 1);
      const cantRegalo = Math.floor(totalTrigger / minCompra) * cantGratisBloque;

      if (cantRegalo <= 0) {
        // Si ya no cumple la condición, quitar de omitidos para que vuelva a disparar si vuelven a agregar
        regalosOmitidos.delete(promo.id);
        continue;
      }

      if (regalosOmitidos.has(promo.id)) {
        continue;
      }

      regalosActivosIds.add(promo.id);
      const existente = carrito.find((i) => i.esRegaloPromo && Number(i.idPromocionRegalo) === promo.id);

      if (existente) {
        existente.cantidad = cantRegalo;
        existente.precio = 0;
        existente.subtotal = 0;
        existente.promocion = `🎁 ${promo.descripcion}`;
      } else {
        const prodRegalo = this.getProducto(promo.idProductoRegalo!);
        const nuevoRegalo: any = {
          ...(prodRegalo || {}),
          id: promo.idProductoRegalo!,
          nombre: prodRegalo?.nombre || promo.producto_regalo_nombre || `Producto #${promo.idProductoRegalo}`,
          unidad_medida: prodRegalo?.unidad_medida || promo.producto_regalo_unidad || 'Pza',
          cantidad: cantRegalo,
          precio: 0,
          precio_base: prodRegalo ? (Number(prodRegalo.precio) || 0) : 0,
          subtotal: 0,
          promocion: `🎁 ${promo.descripcion}`,
          notas: '',
          precioAutorizado: false,
          esRegaloPromo: true,
          idPromocionRegalo: promo.id,
        };
        if (opciones.esComandero) {
          nuevoRegalo.subcuentaIdx = opciones.subcuentaActivaIdx ?? 0;
        }
        carrito.push(nuevoRegalo);
      }
    }

    // Quitar regalos que ya no cumplen condición o fueron omitidos
    for (let i = carrito.length - 1; i >= 0; i--) {
      const it = carrito[i];
      if (it.esRegaloPromo && it.idPromocionRegalo && !regalosActivosIds.has(Number(it.idPromocionRegalo))) {
        carrito.splice(i, 1);
      }
    }
  }

  private calcularPrecioEspecial(
    idCliente: number,
    idProducto: number,
    idCategoria: number | null,
    idSucursal: number,
    cantProducto: number,
    cantCategoria: number,
    cantTotalCarrito: number,
    precioBase: number,
    hoyLocal: string
  ): number | null {
    const tarifas = this.preciosClienteByCliente.get(idCliente);
    if (!tarifas || tarifas.length === 0) {
      return null;
    }

    const aplicables: Array<{ pc: PosPrecioCliente; prioSuc: number; prioAlc: number; precioCalc: number; minQty: number }> = [];

    for (const pc of tarifas) {
      if (pc.idSucursal !== null && pc.idSucursal !== undefined && Number(pc.idSucursal) !== idSucursal) {
        continue;
      }
      if (!pc.sin_vigencia) {
        if (pc.fecha_inicio && pc.fecha_inicio.slice(0, 10) > hoyLocal) continue;
        if (pc.fecha_fin && pc.fecha_fin.slice(0, 10) < hoyLocal) continue;
      }

      let coincide = false;
      let cantEval = cantProducto;
      let prioAlc = 1;

      if (pc.alcance === 'producto' && pc.idProducto === idProducto) {
        coincide = true;
        cantEval = cantProducto;
        prioAlc = 3;
      } else if (pc.alcance === 'categoria' && idCategoria && pc.idCategoria === idCategoria) {
        coincide = true;
        cantEval = cantCategoria;
        prioAlc = 2;
      } else if (pc.alcance === 'todo') {
        coincide = true;
        cantEval = cantTotalCarrito;
        prioAlc = 1;
      }

      if (!coincide) continue;

      const minQty = Math.max(1, Number(pc.cantidad_minima) || 1);
      if (cantEval < minQty) continue;

      const valorAjuste = Number(pc.valor_ajuste) || 0;
      let precioCalc = precioBase;
      switch (pc.tipo_ajuste) {
        case 'fijo':
          precioCalc = Math.max(0, valorAjuste);
          break;
        case 'descuento_porcentaje':
          precioCalc = Math.max(0, precioBase - (precioBase * (valorAjuste / 100)));
          break;
        case 'aumento_porcentaje':
          precioCalc = precioBase + (precioBase * (valorAjuste / 100));
          break;
        case 'descuento_fijo':
          precioCalc = Math.max(0, precioBase - valorAjuste);
          break;
        case 'aumento_fijo':
          precioCalc = precioBase + valorAjuste;
          break;
        default:
          precioCalc = Number(pc.precio_especial) || precioBase;
          break;
      }

      aplicables.push({
        pc,
        prioSuc: pc.idSucursal !== null ? 1 : 0,
        prioAlc,
        precioCalc: round2(precioCalc),
        minQty
      });
    }

    if (aplicables.length === 0) {
      return null;
    }

    // Prioridad: sucursal específica > global, producto > categoría > todo, mayor volumen, menor precio
    aplicables.sort((a, b) => {
      if (b.prioSuc !== a.prioSuc) return b.prioSuc - a.prioSuc;
      if (b.prioAlc !== a.prioAlc) return b.prioAlc - a.prioAlc;
      if (b.minQty !== a.minQty) return b.minQty - a.minQty;
      return a.precioCalc - b.precioCalc;
    });

    return aplicables[0].precioCalc;
  }
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}
