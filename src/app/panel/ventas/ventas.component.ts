import { Component, OnInit, OnDestroy, Renderer2, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { NgSelectComponent } from '@ng-select/ng-select';
import { Observable, Subject, Subscription } from 'rxjs';
import { ProductosService } from '../../services/productos.service';
import { VentasService } from '../../services/ventas.service';
import { ClientesService } from '../../services/clientes.service';
import { PreciosService } from '../../services/precios.service';
import { AuthService } from '../../services/auth.service';
import { CanalesVentaService } from '../../services/canales-venta.service';
import Swal from 'sweetalert2';
import { SucursalesService } from '../../services/sucursales.service';
declare var bootstrap: any;
import CryptoJS from 'crypto-js';
import { environment } from '../../../environments/environment';
import { PrintService, TicketData } from '../../services/print.service';
import { CajasService } from '../../services/cajas.service';
import { PosCacheService } from '../../services/pos-cache.service';
import { ComandasService } from '../../services/comandas.service';
import { ConfiguracionSistemaService } from '../../services/configuracion-sistema.service';
import { CATALOGOS_SAT_DEFAULT, CatalogosSat, FacturacionService } from '../../services/facturacion.service';
import { NotificacionesPantallaService, NuevaNotificacionPantalla } from '../../services/notificaciones-pantalla.service';
import { ActivatedRoute, Router } from '@angular/router';

@Component({
  selector: 'app-ventas',
  templateUrl: './ventas.component.html',
  styleUrls: ['./ventas.component.css']
})
export class VentasComponent implements OnInit, OnDestroy{
  productos: any[] = [];
  clientes: any[] = [];
  carrito: any[] = [];
  idCliente: any = null; // Cliente opcional
  formProd: FormGroup;
  @ViewChild('posBuscadorSelect') posBuscadorSelect?: NgSelectComponent;
  total: number = 0;
  subTotal: number = 0;
  iva: number = 0;
  extras: number = 0;
  descuentos: number = 0;
  canalesVenta: any[] = [];
  idCanalVenta: any = null;
  typeaheadInput$ = new Subject<string>();
  pago:any = 0;
  cambio:number = 0;
  metodoPago: string = 'efectivo';
  idSucursal:any = 0;
  productosRapidos: any[] = [];
  categorias: any[] = [];
  categoriaActiva: 'rapidos' | 'todos' | number = 'rapidos';
  manejaIva: boolean = false;
  calculaIvaPos: boolean = false;
  imprimeTicket: boolean = true;
  activeTabMovil: 'cliente' | 'productos' | 'carrito' = 'cliente';
  colores = [
    'rgba(76, 175, 80, 0.25)',   // Verde
    'rgba(33, 150, 243, 0.25)',  // Azul
    'rgba(255, 152, 0, 0.25)',   // Naranja
    'rgba(156, 39, 176, 0.25)',  // Morado
    'rgba(0, 150, 136, 0.25)',   // Turquesa
    'rgba(233, 30, 99, 0.25)',   // Rosa
    'rgba(121, 85, 72, 0.25)',   // Café
    'rgba(96, 125, 139, 0.25)'   // Gris azulado
  ];

  estatusVenta: number = 1; // 1=Completada, 2=Orden, 3=Crédito
  estatusVentaPredeterminado: number = 1; // Para cargar el estatus predeterminado desde la caja
  notasVenta: string = '';
  abonosModalVentas: any[] = [];
  ventaSeleccionadaAbono: any = null;
  montoAbonoInput: number = 0;
  metodoPagoAbono: string = 'efectivo';

  // Pago Dividido / Mixto
  esPagoDividido: boolean = false;
  pagosDivididos: Array<{ metodo_pago: string; monto: number; recibido?: number }> = [];
  pagosRegistradosFinalizados: Array<{ metodo_pago: string; monto: number; recibido?: number }> = [];

  // Pedidos Pendientes en POS
  ordenesPendientes: any[] = [];
  tabPedidosPendientes: 'listos' | 'ordenes' | 'preparacion' = 'listos';
  ordenACobrar: any = null;
  resumenFinalizacion: any = null;
  estatusEntregaPos: number = 1;
  metodoPagoEntregaPos: string = 'efectivo';
  clienteSeleccionado: any = null;
  ordenSeleccionadaDetalle: number | null = null;
  productosDeOrdenSeleccionada: any[] = [];
  cargandoDetalleOrden: boolean = false;
  private pedidosPollTimer: any = null;
  private cargandoPedidosEnVuelo: boolean = false;
  private ordenesPosInicializadas: boolean = false;
  private comandasListasPosConocidasIds = new Set<number>();
  sonidoActivo$: Observable<boolean>;
  private onVisibilityChangeHandler = () => {
    if (typeof document !== 'undefined' && !document.hidden) {
      this.cargarPedidosPendientes(true);
    }
  };

  // Edición de Órdenes de Venta
  idVentaEditando: number | null = null;
  folioEditando: string | null = null;
  ventaEditandoTieneComanda: boolean = false;
  autorizacionComandaPos: { user: string; password: string; motivo: string; autorizadorNombre: string } | null = null;
  roleId: number = 0;
  notaAbiertaIdx: number | null = null;
  regalosOmitidos = new Set<number>();

  // Estado de carga del catálogo en RAM y protección contra doble clic
  cargandoCatalogo: boolean = false;
  guardandoVenta: boolean = false;
  entregandoOrdenPos: boolean = false;
  private ordenPendientePorCargar: any = null;

  // Facturación CFDI 4.0 desde POS (solo visible si Facturama está activo)
  facturacionHabilitada: boolean = false;
  catalogosSat: CatalogosSat = CATALOGOS_SAT_DEFAULT;
  ultimaVentaGuardada: any = null;
  ultimaVentaFacturada: any = null;
  timbrandoPos: boolean = false;
  facturaPosForm = {
    rfc: '',
    razon_social: '',
    codigo_postal: '',
    regimen_fiscal: '612',
    uso_cfdi: 'G03',
    forma_pago: '01',
    metodo_pago: 'PUE',
    email: '',
    guardar_en_cliente: true,
    enviar_correo: false
  };
  private configSub?: Subscription;

  constructor(
    private fb: FormBuilder,
    private productoService: ProductosService,
    private ventasService: VentasService,
    private clientesService: ClientesService,
    private preciosService: PreciosService,
    private authService: AuthService,
    private canalesVentaService: CanalesVentaService,
    private renderer: Renderer2,
    private sucursalesService: SucursalesService,
    private printService: PrintService,
    private cajasService: CajasService,
    private posCache: PosCacheService,
    private comandasService: ComandasService,
    private configService: ConfiguracionSistemaService,
    private facturacionService: FacturacionService,
    private notificacionesService: NotificacionesPantallaService,
    private route: ActivatedRoute,
    private router: Router
  ) {
    this.sonidoActivo$ = this.notificacionesService.sonidoActivo$;
    this.formProd = this.fb.group({
      idProducto: [null, Validators.required],
      cantidad: [1, [Validators.required, Validators.min(0.001)]]
    });
    this.idSucursal=localStorage.getItem('idSucursal');
    this.manejaIva = localStorage.getItem('manejaIva') === '1';
    this.calculaIvaPos = this.manejaIva && localStorage.getItem('calculaIvaPos') === '1';
    this.imprimeTicket = localStorage.getItem('imprimeTicket') !== '0';
    const encTipo = localStorage.getItem('idTipo') || '';
    if (encTipo) {
      try {
        this.roleId = parseInt(CryptoJS.AES.decrypt(encTipo, environment.secretKey).toString(CryptoJS.enc.Utf8), 10) || 0;
      } catch {
        this.roleId = 0;
      }
    }
  }

  get esAdminOSupervisor(): boolean {
    return this.roleId === 1 || this.roleId === 2;
  }



  ngOnInit(): void {
    this.configSub = this.configService.config$.subscribe(cfg => {
      this.facturacionHabilitada = !!cfg.facturacion_habilitada;
    });
    this.inicializarPos(false);
    this.iniciarPollingPedidosPendientes();

    this.route.queryParams.subscribe(params => {
      const editVentaId = params['editVentaId'];
      if (editVentaId) {
        this.ventasService.obtenerDetalleVenta(parseInt(editVentaId)).subscribe({
          next: (res: any) => {
            if (res && res.success && res.data) {
              if (this.posCache.loaded) {
                this.cargarOrdenParaEditar(res.data);
              } else {
                this.ordenPendientePorCargar = res.data;
              }
            }
          },
          error: (err) => {
            console.error('Error al cargar la orden de venta:', err);
            Swal.fire('Error', 'No se pudo cargar la orden de venta seleccionada.', 'error');
          }
        });
      }
    });
  }

  ngOnDestroy(): void {
    this.configSub?.unsubscribe();
    this.detenerPollingPedidosPendientes();
    // Limpiar catálogo en RAM al salir del POS para forzar carga fresca al volver a entrar
    this.posCache.clear();
  }

  private iniciarPollingPedidosPendientes(): void {
    this.detenerPollingPedidosPendientes();
    if (typeof window === 'undefined') return;

    this.pedidosPollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      this.cargarPedidosPendientes(true);
    }, 8000);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChangeHandler);
    }
  }

  private detenerPollingPedidosPendientes(): void {
    if (this.pedidosPollTimer) {
      clearInterval(this.pedidosPollTimer);
      this.pedidosPollTimer = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChangeHandler);
    }
  }

  private getIdCajaActual(): number | null {
    try {
      const encryptedCaja = localStorage.getItem('idCaja');
      if (encryptedCaja) {
        const decryptedIdCaja = CryptoJS.AES.decrypt(encryptedCaja, environment.secretKey).toString(CryptoJS.enc.Utf8);
        if (decryptedIdCaja) {
          const parsed = parseInt(decryptedIdCaja, 10);
          return isNaN(parsed) ? null : parsed;
        }
      }
    } catch (e) {
      console.error('Error al desencriptar idCaja:', e);
    }
    return null;
  }

  /**
   * Carga todo el catálogo del POS en 1 sola petición y lo indexa en memoria RAM.
   */
  inicializarPos(esRecargaManual: boolean = false): void {
    const idSucursalNum = parseInt(this.idSucursal, 10);
    if (!idSucursalNum) {
      return;
    }

    const idCaja = this.getIdCajaActual();
    this.cargandoCatalogo = true;

    this.posCache.initPos(idSucursalNum, idCaja).subscribe({
      next: (res) => {
        this.cargandoCatalogo = false;
        if (!res || !res.success || !res.data) {
          return;
        }

        const data = res.data;

        // 1. Configuración de la sucursal
        if (data.sucursal) {
          const activeSuc = data.sucursal;
          localStorage.setItem('sucursal', activeSuc.sucursal || '');
          localStorage.setItem('direccionSucursal', activeSuc.direccion || '');
          localStorage.setItem('telefonoSucursal', activeSuc.telefono || '');
          localStorage.setItem('manejaIva', (activeSuc.manejaIva ?? 0).toString());
          localStorage.setItem('calculaIvaPos', (activeSuc.calculaIvaPos ?? 0).toString());
          localStorage.setItem('imprimeTicket', (activeSuc.imprimeTicket ?? 1).toString());
          localStorage.setItem('bloqueoStock', activeSuc.bloqueoStock || 'estricto');

          this.manejaIva = activeSuc.manejaIva === 1 || activeSuc.manejaIva === true;
          this.calculaIvaPos = this.manejaIva && (activeSuc.calculaIvaPos === 1 || activeSuc.calculaIvaPos === true);
          this.imprimeTicket = activeSuc.imprimeTicket !== 0 && activeSuc.imprimeTicket !== false;
        }

        // 2. Estatus predeterminado de la caja
        if (data.caja && !this.idVentaEditando) {
          this.estatusVentaPredeterminado = data.caja.estatus_predeterminado || 1;
          if (!esRecargaManual) {
            this.estatusVenta = this.estatusVentaPredeterminado;
            if (this.estatusVenta === 3) {
              this.metodoPago = 'credito';
              this.pago = this.total;
            }
          }
        }

        // 3. Productos y selección rápida (ya vienen con precio base y stock disponible)
        this.productos = (data.productos || []).map((producto: any) => ({
          ...producto,
          imagenUrl: this.productoService.resolveImagenUrl(producto.imagen),
          imagenError: false,
          disabled: this.isDisabled(producto)
        }));

        this.productosRapidos = (data.productos_rapidos || []).map((producto: any) => ({
          ...producto,
          imagenUrl: this.productoService.resolveImagenUrl(producto.imagen),
          imagenError: false,
          disabled: this.isDisabled(producto)
        }));

        // Categorías activas que tengan al menos un producto vendible
        this.categorias = (data.categorias || []).filter((cat: any) =>
          this.productos.some((p: any) => Number(p.idCategoria) === Number(cat.id))
        );
        if (typeof this.categoriaActiva === 'number' && !this.categorias.some((c: any) => Number(c.id) === this.categoriaActiva)) {
          this.categoriaActiva = 'rapidos';
        }

        // 4. Clientes (ya vienen con saldo_pendiente y credito_disponible)
        this.clientes = data.clientes || [];
        if (this.idCliente) {
          this.clienteSeleccionado = this.posCache.getCliente(this.idCliente) || null;
        }

        // 5. Canales de venta
        this.canalesVenta = (data.canales_venta || []).filter((c: any) => c.activo === 1 || c.activo === true);
        if (!this.idCanalVenta || !this.canalesVenta.some((c: any) => c.id === this.idCanalVenta)) {
          const comedor = this.canalesVenta.find((c: any) => c.id === 1);
          if (comedor) {
            this.idCanalVenta = comedor.id;
          }
        }

        // 6. Pedidos pendientes (solo estatus = 2)
        this.ordenesPendientes = data.ordenes_pendientes || [];
        this.procesarNotificacionesPedidosListos(this.ordenesPendientes);

        // Si había una orden esperando a que terminara de cargar el catálogo en RAM, cargarla ahora
        if (this.ordenPendientePorCargar) {
          const ord = this.ordenPendientePorCargar;
          this.ordenPendientePorCargar = null;
          this.cargarOrdenParaEditar(ord);
        }

        // Si fue recarga manual, refrescar carrito en curso (sin tocar precios autorizados manualmente)
        if (esRecargaManual) {
          this.recalcularPreciosCarritoLocal();
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: 'Catálogo actualizado',
            showConfirmButton: false,
            timer: 1500
          });
        } else {
          this.calcularTotal();
        }
      },
      error: (err) => {
        this.cargandoCatalogo = false;
        console.error('Error al inicializar catálogo del POS:', err);
        if (esRecargaManual) {
          Swal.fire('Error', 'No se pudo recargar el catálogo del POS.', 'error');
        }
      }
    });
  }

  recargarCatalogo(): void {
    if (this.cargandoCatalogo) return;
    this.inicializarPos(true);
  }

  get productosGridMostrados(): any[] {
    if (this.categoriaActiva === 'rapidos') {
      return this.productosRapidos;
    }
    if (this.categoriaActiva === 'todos') {
      return this.productos;
    }
    return this.productos.filter((p: any) => Number(p.idCategoria) === this.categoriaActiva);
  }

  seleccionarCategoriaPos(cat: 'rapidos' | 'todos' | number): void {
    this.categoriaActiva = cat;
  }

  customSearch(term: string, item: any) {
    term = term.toLowerCase(); // Convertir el término a minúsculas para una búsqueda insensible a mayúsculas.
    
    // Verificamos si el código, nombre o categoría contienen el término.
    const codigoMatch = item.codigo && item.codigo.toLowerCase().includes(term);
    const nombreMatch = item.nombre && item.nombre.toLowerCase().includes(term);
    const catMatch = item.categoria_nombre && item.categoria_nombre.toLowerCase().includes(term);
    
    return nombreMatch || codigoMatch || catMatch;
  }

  enfocarBuscadorPos(): void {
    this.posBuscadorSelect?.focus();
  }

  agregarProductoDesdeBuscador(productoSeleccionado?: any): void {
    const idProducto = productoSeleccionado?.id ?? this.formProd.get('idProducto')?.value;
    if (!idProducto) {
      return;
    }
    this.agregarProducto(idProducto);
  }

  agregarProducto(idProductoParam?: any): void {
    const idProducto = idProductoParam ?? this.formProd.get('idProducto')?.value;
    const cantidad = Number(this.formProd.get('cantidad')?.value) || 1;
    const producto = this.posCache.getProducto(idProducto) || this.productos.find(p => p.id == idProducto);
    if (producto) {
      const existente = this.carrito.find(
        (i) => Number(i.id) === Number(producto.id) && !(i.notas || '').trim() && !i.esRegaloPromo && !i.precioAutorizado
      );

      if (existente) {
        existente.cantidad = Math.round(((Number(existente.cantidad) || 0) + cantidad) * 1000) / 1000;
      } else {
        this.carrito.unshift({
          ...producto,
          cantidad,
          precio: Number(producto.precio) || 0,
          precio_base: Number(producto.precio) || 0,
          subtotal: (Number(producto.precio) || 0) * cantidad,
          promocion: '',
          notas: '',
          precioAutorizado: false
        });
        if (this.notaAbiertaIdx !== null) {
          this.notaAbiertaIdx++;
        }
      }
      this.recalcularPreciosCarritoLocal();

      setTimeout(() => {
        this.formProd.reset({ idProducto: null, cantidad: 1 });
        this.posBuscadorSelect?.clearModel();
        if (this.posBuscadorSelect) {
          this.posBuscadorSelect.searchTerm = '';
          this.posBuscadorSelect.close();
        }
      }, 0);
    }
  }

  actualizarSubtotal(item: any): void {
    if (item.esRegaloPromo) return;
    const cantidad = Number(item.cantidad) || 0;
    if (this.requiereAutorizacionComandaParaItem(item, cantidad)) {
      const cantidadSolicitada = cantidad;
      item.cantidad = item.cantidadOriginalComanda;
      this.aplicarRecalculoSubtotal(item);
      this.solicitarAutorizacionEdicionComanda(
        `reducir la cantidad de "${item.nombre}" (de ${item.cantidadOriginalComanda} a ${cantidadSolicitada})`,
        () => {
          item.cantidad = cantidadSolicitada;
          this.aplicarRecalculoSubtotal(item);
        }
      );
      return;
    }
    this.aplicarRecalculoSubtotal(item);
  }

  private aplicarRecalculoSubtotal(item: any): void {
    if (item.precioAutorizado) {
      const cantidad = Number(item.cantidad) || 0;
      item.subtotal = Math.round(cantidad * (Number(item.precio) || 0) * 100) / 100;
    }
    this.recalcularPreciosCarritoLocal();
  }

  private recalcularPreciosCarritoLocal(): void {
    if (this.carrito.length === 0) {
      this.calcularTotal();
      return;
    }

    this.posCache.aplicarPromocionesACarrito(
      this.carrito,
      Number(this.idSucursal),
      this.idCliente,
      { regalosOmitidos: this.regalosOmitidos }
    );

    if (this.notaAbiertaIdx !== null && this.notaAbiertaIdx >= this.carrito.length) {
      this.notaAbiertaIdx = null;
    }

    this.calcularTotal();
  }

  calcularTotal(): void {
    const desglosarIvaPos = this.manejaIva && this.calculaIvaPos;
    let sumBase = 0;
    let sumIva = 0;
    let sumTotalLineas = 0;

    for (const item of this.carrito) {
      const prodRef = this.posCache.getProducto(item.id);
      const aplicaIva = item.aplica_iva !== undefined ? !!item.aplica_iva : Boolean(prodRef?.aplica_iva);
      const ivaIncluido = item.iva_incluido !== undefined
        ? !!item.iva_incluido
        : (prodRef?.iva_incluido !== undefined ? !!prodRef.iva_incluido : true);
      const porcentajeIva = item.porcentaje_iva !== undefined && item.porcentaje_iva !== null
        ? Number(item.porcentaje_iva)
        : (prodRef?.porcentaje_iva !== undefined && prodRef?.porcentaje_iva !== null ? Number(prodRef.porcentaje_iva) : 16);

      item.aplica_iva = aplicaIva;
      item.iva_incluido = ivaIncluido;
      item.porcentaje_iva = porcentajeIva;

      const lineImporte = Number(item.subtotal) || 0;
      let baseLinea = lineImporte;
      let ivaLinea = 0;
      let totalLinea = lineImporte;

      if (desglosarIvaPos && aplicaIva && porcentajeIva > 0) {
        const tasa = porcentajeIva / 100;
        if (ivaIncluido) {
          baseLinea = lineImporte / (1 + tasa);
          ivaLinea = lineImporte - baseLinea;
          totalLinea = lineImporte;
        } else {
          baseLinea = lineImporte;
          ivaLinea = lineImporte * tasa;
          totalLinea = lineImporte + ivaLinea;
        }
      }

      item.iva_monto = Math.round(ivaLinea * 100) / 100;
      sumBase += baseLinea;
      sumIva += ivaLinea;
      sumTotalLineas += totalLinea;
    }

    const brutoProductos = this.carrito.reduce((sum, item) => sum + (Number(item.subtotal) || 0), 0);

    // Calcular extras (cargos de envío) si hay un canal seleccionado
    if (this.idCanalVenta) {
      const canal = this.canalesVenta.find(c => c.id === this.idCanalVenta);
      if (canal && parseFloat(canal.cargo_cliente) > 0) {
        const minimoEnvioGratis = parseFloat(canal.minimo_envio_gratis);
        if (minimoEnvioGratis > 0 && brutoProductos >= minimoEnvioGratis) {
          this.extras = 0;
        } else {
          this.extras = parseFloat(canal.cargo_cliente);
        }
      } else {
        this.extras = 0;
      }
    } else {
      this.extras = 0;
    }

    const descuentos = Number(this.descuentos) || 0;
    const extras = Number(this.extras) || 0;

    this.subTotal = Math.round(sumBase * 100) / 100;
    this.iva = desglosarIvaPos ? Math.round(sumIva * 100) / 100 : 0;
    this.total = Math.max(0, Math.round((sumTotalLineas + extras - descuentos) * 100) / 100);
  }

  toggleNotaItemPos(idx: number): void {
    this.notaAbiertaIdx = this.notaAbiertaIdx === idx ? null : idx;
  }

  private ajustarNotaAbiertaAlEliminar(idxEliminado: number): void {
    if (this.notaAbiertaIdx === idxEliminado) {
      this.notaAbiertaIdx = null;
    } else if (this.notaAbiertaIdx !== null && this.notaAbiertaIdx > idxEliminado) {
      this.notaAbiertaIdx--;
    }
  }

  eliminarProducto(index: number): void {
    const item = this.carrito[index];
    if (!item) return;

    if (this.requiereAutorizacionComandaParaItem(item, 0)) {
      this.solicitarAutorizacionEdicionComanda(
        `eliminar "${item.nombre}" de la orden vinculada a comanda`,
        () => {
          const idxActual = this.carrito.indexOf(item);
          if (idxActual !== -1) {
            this.carrito.splice(idxActual, 1);
            if (item.esRegaloPromo && item.idPromocionRegalo) {
              this.regalosOmitidos.add(Number(item.idPromocionRegalo));
            }
            this.ajustarNotaAbiertaAlEliminar(idxActual);
            this.recalcularPreciosCarritoLocal();
          }
        }
      );
      return;
    }

    this.carrito.splice(index, 1);
    if (item.esRegaloPromo && item.idPromocionRegalo) {
      this.regalosOmitidos.add(Number(item.idPromocionRegalo));
    }
    this.ajustarNotaAbiertaAlEliminar(index);
    this.recalcularPreciosCarritoLocal();
  }

  private requiereAutorizacionComandaParaItem(item: any, nuevaCantidad: number): boolean {
    if (!this.idVentaEditando || !this.ventaEditandoTieneComanda) return false;
    if (!item || !item.esDeComanda) return false;
    if (this.esAdminOSupervisor || this.autorizacionComandaPos) return false;
    const orig = Number(item.cantidadOriginalComanda) || 0;
    return nuevaCantidad < (orig - 0.0005);
  }

  private solicitarAutorizacionEdicionComanda(accionDesc: string, onAutorizado: () => void): void {
    Swal.fire({
      title: 'Autorización de Supervisor',
      html: `
        <div class="alert alert-warning py-2 px-3 small text-start mb-3">
          <i class="bi bi-shield-lock-fill me-1"></i>
          Esta orden proviene de una <strong>Comanda</strong>. Se requiere un Administrador o Supervisor para ${accionDesc}.
        </div>
        <div class="mb-2 text-start">
          <label for="swal-pos-sup-user" class="form-label small fw-bold mb-1">Usuario Admin / Supervisor *</label>
          <input id="swal-pos-sup-user" class="form-control form-control-sm" placeholder="Usuario autorizador" autocomplete="off">
        </div>
        <div class="mb-2 text-start">
          <label for="swal-pos-sup-pass" class="form-label small fw-bold mb-1">Contraseña *</label>
          <input id="swal-pos-sup-pass" type="password" class="form-control form-control-sm" placeholder="Contraseña" autocomplete="new-password">
        </div>
        <div class="text-start">
          <label for="swal-pos-sup-motivo" class="form-label small fw-bold mb-1">Motivo del ajuste *</label>
          <textarea id="swal-pos-sup-motivo" class="form-control form-control-sm" rows="2" placeholder="Ej. Producto devuelto, error de captura..."></textarea>
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'Autorizar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#0d6efd',
      cancelButtonColor: '#6c757d',
      preConfirm: () => {
        const user = ((document.getElementById('swal-pos-sup-user') as HTMLInputElement)?.value || '').trim();
        const password = (document.getElementById('swal-pos-sup-pass') as HTMLInputElement)?.value || '';
        const motivo = ((document.getElementById('swal-pos-sup-motivo') as HTMLTextAreaElement)?.value || '').trim();

        if (!user || !password) {
          Swal.showValidationMessage('Ingresa usuario y contraseña de un Administrador o Supervisor.');
          return false;
        }
        if (motivo.length < 3) {
          Swal.showValidationMessage('Escribe el motivo del ajuste (mínimo 3 caracteres).');
          return false;
        }
        return { user, password, motivo };
      }
    }).then((result) => {
      if (result.isConfirmed && result.value) {
        const { user, password, motivo } = result.value;
        this.authService.autorizarPrecio({ user, password }).subscribe({
          next: (res: any) => {
            if (res && res.success) {
              this.autorizacionComandaPos = {
                user,
                password,
                motivo,
                autorizadorNombre: res.autorizador_nombre || user
              };
              onAutorizado();
              Swal.fire({
                toast: true,
                position: 'top-end',
                icon: 'success',
                title: `Autorizado por ${this.autorizacionComandaPos.autorizadorNombre}`,
                showConfirmButton: false,
                timer: 1800
              });
            } else {
              Swal.fire('No autorizado', res?.message || 'Credenciales de autorización incorrectas.', 'error');
            }
          },
          error: () => {
            Swal.fire('Error', 'No se pudo validar la autorización con el servidor.', 'error');
          }
        });
      }
    });
  }

  ventaDirectaSeleccionada = false;
  enviarAPreparacionAlGuardar = false;

  get totalCobro(): number {
    return this.ordenACobrar ? (Number(this.ordenACobrar.total) || 0) : this.total;
  }

  get subTotalCobro(): number {
    return this.ordenACobrar ? (Number(this.ordenACobrar.subtotal) || 0) : this.subTotal;
  }

  get ivaCobro(): number {
    return this.ordenACobrar ? (Number(this.ordenACobrar.iva) || 0) : this.iva;
  }

  get clienteCobro(): any {
    if (this.ordenACobrar) {
      return this.ordenACobrar.cliente || this.posCache.getCliente(this.ordenACobrar.idCliente) || null;
    }
    return this.clienteSeleccionado;
  }

  pagar(){
    this.ordenACobrar = null;
    this.pago = null;
    this.ventaDirectaSeleccionada = false;
    this.enviarAPreparacionAlGuardar = false;
    this.esPagoDividido = false;
    this.pagosDivididos = [];
    if (this.estatusVenta === 2) {
      this.metodoPago = 'efectivo';
      this.pago = 0;
    } else if (this.estatusVenta === 3) {
      this.metodoPago = 'credito';
      this.pago = this.totalCobro;
    } else {
      this.metodoPago = 'efectivo';
      this.pago = null;
    }
  }

  seleccionarVentaDirecta(): void {
    this.ventaDirectaSeleccionada = true;
    this.esPagoDividido = false;
    this.estatusVenta = 1;
    this.metodoPago = 'efectivo';
    this.pago = null;
    this.pagosDivididos = [];
    setTimeout(() => {
      var pagoInput = document.getElementById("pagoInput");
      pagoInput?.focus();
    }, 300);
  }

  cambiarModoPagoDirecto(modo: 'unico' | 'dividido'): void {
    if (modo === 'dividido') {
      this.esPagoDividido = true;
      if (this.pagosDivididos.length === 0) {
        this.pagosDivididos = [
          { metodo_pago: 'efectivo', monto: this.totalCobro, recibido: this.totalCobro }
        ];
      }
    } else {
      this.esPagoDividido = false;
      this.metodoPago = 'efectivo';
      this.pago = null;
      setTimeout(() => {
        var pagoInput = document.getElementById("pagoInput");
        pagoInput?.focus();
      }, 200);
    }
  }

  agregarMetodoPagoDividido(): void {
    const restante = this.getSaldoRestanteDividido();
    const nuevoMonto = restante > 0 ? restante : 0;
    const tieneEfectivo = this.pagosDivididos.some(p => p.metodo_pago === 'efectivo');
    const metodoSugerido = tieneEfectivo ? 'tarjeta' : 'efectivo';
    this.pagosDivididos.push({
      metodo_pago: metodoSugerido,
      monto: nuevoMonto,
      recibido: metodoSugerido === 'efectivo' ? nuevoMonto : undefined
    });
  }

  agregarMetodoDirecto(metodo: 'efectivo' | 'tarjeta' | 'transferencia'): void {
    const restante = Math.max(0, this.getSaldoRestanteDividido());
    this.pagosDivididos.push({
      metodo_pago: metodo,
      monto: restante,
      recibido: metodo === 'efectivo' ? restante : undefined
    });
  }

  eliminarMetodoPagoDividido(index: number): void {
    if (this.pagosDivididos.length > 1) {
      this.pagosDivididos.splice(index, 1);
    }
  }

  getTotalCubiertoDividido(): number {
    return Math.round(this.pagosDivididos.reduce((acc, curr) => acc + (Number(curr.monto) || 0), 0) * 100) / 100;
  }

  getSaldoRestanteDividido(): number {
    const restante = Math.round((this.totalCobro - this.getTotalCubiertoDividido()) * 100) / 100;
    return restante;
  }

  getPorcentajeCubierto(): number {
    if (!this.totalCobro || this.totalCobro === 0) return 100;
    const cubierto = this.getTotalCubiertoDividido();
    return Math.min(100, Math.max(0, Math.round((cubierto / this.totalCobro) * 100)));
  }

  asignarRestanteAPago(index: number): void {
    const saldo = this.getSaldoRestanteDividido();
    if (this.pagosDivididos[index]) {
      const nuevo = Math.max(0, Math.round(((Number(this.pagosDivididos[index].monto) || 0) + saldo) * 100) / 100);
      this.pagosDivididos[index].monto = nuevo;
      if (this.pagosDivididos[index].metodo_pago === 'efectivo') {
        this.pagosDivididos[index].recibido = nuevo;
      }
    }
  }

  dividirEnPartesIguales(partes: number): void {
    if (partes <= 1 || !this.totalCobro) return;
    const montoPorParte = Math.floor((this.totalCobro / partes) * 100) / 100;
    const ajuste = Math.round((this.totalCobro - (montoPorParte * partes)) * 100) / 100;
    
    this.pagosDivididos = [];
    for (let i = 0; i < partes; i++) {
      const monto = i === 0 ? Number((montoPorParte + ajuste).toFixed(2)) : montoPorParte;
      const metodo = i === 0 ? 'efectivo' : 'tarjeta';
      this.pagosDivididos.push({
        metodo_pago: metodo,
        monto: monto,
        recibido: metodo === 'efectivo' ? monto : undefined
      });
    }
  }

  setPagoRapido(monto: number): void {
    this.pago = monto;
  }

  agregarEfectivoRapido(monto: number): void {
    this.pago = (this.pago || 0) + monto;
  }

  setRecibidoRapido(pagoItem: any, monto: number): void {
    pagoItem.recibido = monto;
  }

  agregarRecibidoRapido(pagoItem: any, monto: number): void {
    pagoItem.recibido = (Number(pagoItem.recibido) || 0) + monto;
  }

  getCambioDividido(): number {
    let cambioTotal = 0;
    for (const p of this.pagosDivididos) {
      if (p.metodo_pago === 'efectivo' && p.recibido && p.recibido > p.monto) {
        cambioTotal += (Number(p.recibido) - Number(p.monto));
      }
    }
    return Math.round(cambioTotal * 100) / 100;
  }

  onMetodoPagoDivididoChange(pagoItem: any, esCambioMonto: boolean = false): void {
    if (pagoItem.metodo_pago !== 'efectivo') {
      pagoItem.recibido = undefined;
    } else if (esCambioMonto) {
      // Al cambiar el monto asignado a efectivo, sincronizar recibido para evitar falsos cambios o bloqueos silenciosos
      pagoItem.recibido = Number(pagoItem.monto) || 0;
    } else if (pagoItem.recibido == null || pagoItem.recibido === 0) {
      pagoItem.recibido = Number(pagoItem.monto) || 0;
    }
  }

  esValidoPagoDividido(): boolean {
    if (!this.esPagoDividido) return true;
    if (this.pagosDivididos.length === 0) return false;
    const cubierto = this.getTotalCubiertoDividido();
    if (Math.abs(this.totalCobro - cubierto) > 0.05) return false;
    for (const p of this.pagosDivididos) {
      if (!p.monto || p.monto <= 0) return false;
      if (p.metodo_pago === 'efectivo' && p.recibido != null && Number(p.recibido) < Number(p.monto)) return false;
    }
    return true;
  }

  seleccionarOrdenVenta(): void {
    this.enviarAPreparacionAlGuardar = false;
    this.estatusVenta = 2;
    this.metodoPago = 'efectivo';
    this.pago = 0;
    this.registrarVenta();
  }

  seleccionarEnviarPreparacion(): void {
    this.enviarAPreparacionAlGuardar = true;
    this.estatusVenta = 2;
    this.metodoPago = 'efectivo';
    this.pago = 0;
    this.registrarVenta();
  }

  seleccionarVentaCredito(): void {
    this.enviarAPreparacionAlGuardar = false;
    this.estatusVenta = 3;
    this.metodoPago = 'credito';
    this.pago = this.totalCobro;
    this.registrarVenta();
  }

  alCambiarMetodoPago(): void {
    if (this.metodoPago === 'credito') {
      this.estatusVenta = 3;
      this.pago = this.totalCobro;
    } else {
      if (this.estatusVenta === 3) {
        this.estatusVenta = 1;
      }
      if (this.metodoPago !== 'efectivo') {
        this.pago = this.totalCobro;
      } else {
        this.pago = null;
        setTimeout(() => {
          document.getElementById("pagoInput")?.focus();
        }, 100);
      }
    }
  }

  alCambiarEstatusVenta(): void {
    if (this.estatusVenta === 3) {
      this.metodoPago = 'credito';
      this.pago = this.total;
    } else if (this.estatusVenta === 2) {
      this.metodoPago = 'efectivo';
      this.pago = 0;
    } else {
      if (this.metodoPago === 'credito') {
        this.metodoPago = 'efectivo';
        this.pago = null;
      }
    }
  }

  getClienteSeleccionado(recalcularCarrito: boolean = true) {
    if (!this.idCliente) {
      this.clienteSeleccionado = null;
    } else {
      this.clienteSeleccionado =
        this.posCache.getCliente(this.idCliente) ||
        this.clientes.find(c => Number(c.id) === Number(this.idCliente)) ||
        null;
    }

    if (recalcularCarrito) {
      this.recalcularPreciosCarritoLocal();
    } else {
      this.calcularTotal();
    }
  }

  cargarOrdenParaEditar(venta: any): void {
    if (!venta) return;
    this.carrito = [];
    this.idCliente = venta.idCliente;
    this.getClienteSeleccionado(false);
    this.idCanalVenta = venta.idCanalVenta;
    
    if (venta.productos && Array.isArray(venta.productos)) {
      venta.productos.forEach((prod: any) => {
        const precioPivot = parseFloat(prod.pivot.precio);
        const cantPivot = parseFloat(prod.pivot.cantidad);
        const prodRef = this.posCache.getProducto(prod.id);
        const aplicaIva = prod.pivot.aplica_iva !== null && prod.pivot.aplica_iva !== undefined
          ? Boolean(prod.pivot.aplica_iva)
          : Boolean(prodRef?.aplica_iva);
        const ivaIncluido = prod.pivot.iva_incluido !== null && prod.pivot.iva_incluido !== undefined
          ? Boolean(prod.pivot.iva_incluido)
          : (prodRef?.iva_incluido !== undefined ? Boolean(prodRef.iva_incluido) : true);
        const porcentajeIva = prod.pivot.porcentaje_iva !== null && prod.pivot.porcentaje_iva !== undefined
          ? parseFloat(prod.pivot.porcentaje_iva)
          : (prodRef?.porcentaje_iva !== undefined && prodRef?.porcentaje_iva !== null ? Number(prodRef.porcentaje_iva) : 16);

        const precioBaseRef = this.posCache.getPrecioBase(prod.id) || precioPivot;
        const fueModificado = Math.abs(precioPivot - precioBaseRef) > 0.009 && !prod.pivot.promocion;

        this.carrito.push({
          id: prod.id,
          nombre: prod.nombre,
          precio: precioPivot,
          precio_base: precioBaseRef,
          cantidad: cantPivot,
          subtotal: parseFloat(prod.pivot.total),
          promocion: prod.pivot.promocion || null,
          notas: prod.pivot.notas || '',
          unidad_medida: prod.unidad_medida,
          aplica_iva: aplicaIva,
          iva_incluido: ivaIncluido,
          porcentaje_iva: porcentajeIva,
          iva_monto: parseFloat(prod.pivot.iva_monto) || 0,
          precioAutorizado: fueModificado,
          esDeComanda: !!venta.tiene_comanda,
          cantidadOriginalComanda: cantPivot
        });
      });
    }

    this.descuentos = parseFloat(venta.descuentos) || 0;
    this.extras = parseFloat(venta.extras) || 0;
    this.iva = parseFloat(venta.iva) || 0;
    this.subTotal = parseFloat(venta.subtotal) || 0;
    this.total = parseFloat(venta.total) || 0;
    
    this.idVentaEditando = venta.id;
    this.folioEditando = venta.folio;
    this.ventaEditandoTieneComanda = !!venta.tiene_comanda;
    this.autorizacionComandaPos = null;
    this.estatusVenta = venta.estatus;
    this.notasVenta = venta.notas || '';
  }

  iniciarEdicionOrden(id: number): void {
    this.ventasService.obtenerDetalleVenta(id).subscribe({
      next: (res: any) => {
        if (res && res.success && res.data) {
          this.cargarOrdenParaEditar(res.data);
          const modalElement = document.getElementById('pedidosPendientesModal');
          if (modalElement) {
            const modal = bootstrap.Modal.getInstance(modalElement);
            modal?.hide();
          }
        }
      },
      error: (err) => {
        console.error('Error al obtener detalle de orden para edición:', err);
        Swal.fire('Error', 'No se pudieron obtener los detalles del pedido.', 'error');
      }
    });
  }

  abrirModalAbonosPos(): void {
    if (!this.idCliente || this.idCliente === 1) return;
    this.clientesService.listarCuentasPendientes(this.idCliente).subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.abonosModalVentas = res.data || [];
          this.ventaSeleccionadaAbono = null;
          this.montoAbonoInput = 0;
          this.metodoPagoAbono = 'efectivo';
          
          const modalElement = document.getElementById('abonosPosModal');
          if (modalElement) {
            const modal = new bootstrap.Modal(modalElement);
            modal.show();
          }
        }
      },
      error: (err) => {
        console.error('Error al cargar cuentas pendientes:', err);
        Swal.fire('Error', 'No se pudieron cargar las cuentas pendientes del cliente.', 'error');
      }
    });
  }

  onSelectVentaAbono(venta: any): void {
    this.ventaSeleccionadaAbono = venta;
    this.montoAbonoInput = venta.saldo_restante;
  }

  registrarAbonoPos(): void {
    if (!this.ventaSeleccionadaAbono) {
      Swal.fire('Atención', 'Por favor, seleccione una venta a abonar.', 'warning');
      return;
    }
    if (this.montoAbonoInput <= 0) {
      Swal.fire('Atención', 'El monto a abonar debe ser mayor a 0.', 'warning');
      return;
    }
    if (this.montoAbonoInput > this.ventaSeleccionadaAbono.saldo_restante) {
      Swal.fire('Atención', 'El monto no puede superar el saldo restante.', 'warning');
      return;
    }

    let idUsuario = CryptoJS.AES.decrypt(localStorage.getItem('idUsuario') || '', environment.secretKey).toString(CryptoJS.enc.Utf8);
    const decryptedIdCaja = CryptoJS.AES.decrypt(localStorage.getItem('idCaja') || '', environment.secretKey).toString(CryptoJS.enc.Utf8);

    const payload = {
      monto: this.montoAbonoInput,
      metodo_pago: this.metodoPagoAbono,
      idUser: parseInt(idUsuario),
      idCaja: decryptedIdCaja ? parseInt(decryptedIdCaja) : null
    };

    this.ventasService.registrarAbono(this.ventaSeleccionadaAbono.id, payload).subscribe({
      next: (res: any) => {
        Swal.fire('Éxito', 'Abono registrado correctamente.', 'success');
        const modalElement = document.getElementById('abonosPosModal');
        if (modalElement) {
          const modal = bootstrap.Modal.getInstance(modalElement);
          modal?.hide();
        }
        if (res && res.cliente_actualizado) {
          const actualizado = this.posCache.aplicarClienteActualizado(res.cliente_actualizado, this.clientes);
          if (actualizado && Number(this.idCliente) === Number(actualizado.id)) {
            this.clienteSeleccionado = { ...actualizado };
          }
        }
        this.ventaSeleccionadaAbono = null;
        this.montoAbonoInput = 0;
      },
      error: (err) => {
        console.error('Error al registrar abono:', err);
        Swal.fire('Error', err.error?.message || 'Error al registrar el abono.', 'error');
      }
    });
  }

  registrarVenta(): void {
    if (this.guardandoVenta) return;
    if (this.ordenACobrar) {
      this.procesarEntregaPos();
      return;
    }
    const debeEnviarPreparacion = this.enviarAPreparacionAlGuardar;
    this.enviarAPreparacionAlGuardar = false;

    // Validaciones para Crédito
    if (this.estatusVenta === 3 || this.metodoPago === 'credito') {
      if (!this.idCliente || this.idCliente === 1) {
        Swal.fire('Atención', 'Se requiere un cliente registrado para realizar una venta a crédito.', 'warning');
        return;
      }
      const clienteObj = this.clienteSeleccionado;
      if (clienteObj && this.total > clienteObj.credito_disponible) {
        Swal.fire('Límite Excedido', `La venta de ${this.total} excede el crédito disponible del cliente (${clienteObj.credito_disponible}).`, 'error');
        return;
      }
    }

    // Validar pago dividido
    if (this.esPagoDividido) {
      if (!this.esValidoPagoDividido()) {
        const restante = this.getSaldoRestanteDividido();
        if (restante > 0) {
          Swal.fire('Pago Incompleto', `Falta cubrir $${restante.toFixed(2)} para completar el total de la venta.`, 'warning');
        } else if (restante < 0) {
          Swal.fire('Monto Excedido', `La suma de métodos de pago excede el total por $${Math.abs(restante).toFixed(2)}.`, 'warning');
        } else {
          Swal.fire('Atención', 'Revise los montos ingresados en los métodos de pago.', 'warning');
        }
        return;
      }
    }

    const decryptedIdCaja = CryptoJS.AES.decrypt(localStorage.getItem('idCaja') || '', environment.secretKey).toString(CryptoJS.enc.Utf8);
    let idUsuario = CryptoJS.AES.decrypt(localStorage.getItem('idUsuario') || '', environment.secretKey).toString(CryptoJS.enc.Utf8);
    const venta: any = {
      idUser: parseInt(idUsuario),
      idCliente: this.idCliente,
      total: this.total,
      descuentos: this.descuentos,
      extras: this.extras,
      iva: this.iva,
      subTotal: this.subTotal,
      idSucursal: this.idSucursal,
      idCaja: decryptedIdCaja ? parseInt(decryptedIdCaja) : null,
      metodo_pago: this.esPagoDividido ? (this.pagosDivididos.length > 1 ? 'mixto' : this.pagosDivididos[0].metodo_pago) : this.metodoPago,
      idCanalVenta: this.idCanalVenta,
      estatus: this.estatusVenta,
      notas: this.notasVenta,
      productos: this.carrito.map(item => ({
        idProducto: item.id,
        cantidad: item.cantidad,
        precio: item.precio,
        promocion: item.promocion,
        notas: (item.notas || '').trim() || null,
        total: item.subtotal,
        aplica_iva: !!item.aplica_iva,
        iva_incluido: item.iva_incluido !== false,
        porcentaje_iva: Number(item.porcentaje_iva ?? 16),
        iva_monto: Number(item.iva_monto || 0),
        idAutorizadorPrecio: item.idAutorizadorPrecio || null,
        precioAnterior: item.precioAnteriorAutorizado ?? null
      }))
    };

    if (this.esPagoDividido) {
      venta.pagos = this.pagosDivididos.map(p => ({
        metodo_pago: p.metodo_pago,
        monto: Number(p.monto),
        idCaja: decryptedIdCaja ? parseInt(decryptedIdCaja) : null
      }));
    }

    if (this.idVentaEditando && this.ventaEditandoTieneComanda && this.autorizacionComandaPos) {
      venta.autorizador_user = this.autorizacionComandaPos.user;
      venta.autorizador_password = this.autorizacionComandaPos.password;
      venta.motivo_ajuste = this.autorizacionComandaPos.motivo;
    }

    const requestObservable = this.idVentaEditando
      ? this.ventasService.actualizarVenta(this.idVentaEditando, venta)
      : this.ventasService.registrarVenta(venta);

    this.guardandoVenta = true;

    requestObservable.subscribe({
      next: (data: any) => {
        this.guardandoVenta = false;
        // Sincronizar stock real y crédito de cliente en RAM con la respuesta de la BD (0 peticiones extra)
        if (data && Array.isArray(data.stock_actualizado) && data.stock_actualizado.length > 0) {
          this.posCache.aplicarStockActualizado(
            data.stock_actualizado,
            this.productos,
            this.productosRapidos,
            (item) => this.isDisabled(item)
          );
          // Reasignar referencia para que ng-select refleje de inmediato productos agotados/habilitados
          this.productos = [...this.productos];
          this.productosRapidos = [...this.productosRapidos];
        }
        if (data && data.cliente_actualizado) {
          const actualizado = this.posCache.aplicarClienteActualizado(data.cliente_actualizado, this.clientes);
          if (actualizado && Number(this.idCliente) === Number(actualizado.id)) {
            this.clienteSeleccionado = { ...actualizado };
          }
        }

        const pagoModalEl = document.getElementById('pagoModal');
        const buildPrintData = (): TicketData => ({
          folio: data.venta.folio,
          fecha: data.venta.fecha,
          cliente: this.clientes.find(c => c.id == this.idCliente)?.nombre || 'Cliente General',
          cajero: localStorage.getItem('userName') || 'N/A',
          canal: this.canalesVenta.find(c => c.id == this.idCanalVenta)?.nombre || 'Comedor',
          metodo_pago: this.esPagoDividido ? (this.pagosDivididos.length > 1 ? 'mixto' : this.pagosDivididos[0].metodo_pago) : this.metodoPago,
          subtotal: this.subTotal,
          descuentos: this.descuentos,
          extras: this.extras,
          iva: this.iva,
          total: this.total,
          pago: this.estatusVenta === 3 ? 0 : (this.pago || this.total),
          cambio: this.cambio,
          pagos: this.esPagoDividido ? this.pagosDivididos : undefined,
          notas: this.notasVenta,
          productos: this.carrito.map(item => ({
            nombre: item.nombre,
            cantidad: item.cantidad,
            precio: item.precio,
            total: item.subtotal,
            promocion: item.promocion,
            notas: (item.notas || '').trim() || null
          }))
        });

        if (debeEnviarPreparacion && data?.venta?.id) {
          const notasParaCocina = this.notasVenta;
          this.guardandoVenta = true;

          this.comandasService.crearDesdeVenta(data.venta.id, notasParaCocina).subscribe({
            next: (cmdRes: any) => {
              this.guardandoVenta = false;

              if (pagoModalEl) {
                bootstrap.Modal.getInstance(pagoModalEl)?.hide();
              }
              this.estatusVenta = this.estatusVentaPredeterminado;
              this.finalizarVenta();
              this.cargarPedidosPendientes(true);

              Swal.fire({
                icon: cmdRes?.sin_cambios ? 'info' : 'success',
                title: cmdRes?.sin_cambios ? 'Orden actualizada' : 'Enviada a preparación',
                text: cmdRes?.message || 'La orden se envió al panel de preparación.',
                showConfirmButton: false,
                timer: 2000
              });
            },
            error: (cmdErr) => {
              this.guardandoVenta = false;
              console.error('Error al enviar venta a preparación:', cmdErr);
              if (pagoModalEl) {
                bootstrap.Modal.getInstance(pagoModalEl)?.hide();
              }
              this.estatusVenta = this.estatusVentaPredeterminado;
              this.finalizarVenta();
              this.cargarPedidosPendientes(true);

              Swal.fire({
                icon: 'warning',
                title: 'Orden guardada como pendiente',
                text: (cmdErr?.error?.message || 'No se pudo enviar a preparación.') + ' Puedes enviarla desde Pedidos Pendientes.'
              });
            }
          });
          return;
        }

        const titleMsg = this.idVentaEditando ? "Venta actualizada correctamente" : "Venta registrada correctamente";
        Swal.fire({
          icon: "success",
          title: titleMsg,
          showConfirmButton: false,
          timer: 1500
        });

        let pagoParaTicket = this.estatusVenta === 3 ? 0 : (this.pago || this.total);
        if (this.esPagoDividido) {
          this.cambio = this.getCambioDividido();
          this.pagosRegistradosFinalizados = JSON.parse(JSON.stringify(this.pagosDivididos));
          if (this.pagosDivididos.length === 1 && this.pagosDivididos[0].metodo_pago === 'efectivo') {
            pagoParaTicket = Number(this.pagosDivididos[0].recibido) || this.total;
          } else {
            pagoParaTicket = this.total;
          }
        } else {
          this.cambio = this.estatusVenta === 3
            ? 0
            : Math.round(Math.max(0, ((this.pago || this.total) - this.total)) * 100) / 100;
          this.pagosRegistradosFinalizados = [];
        }
        
        try {
          const printData: TicketData = {
            ...buildPrintData(),
            pago: pagoParaTicket,
            cambio: this.cambio
          };

          // 1. Imprimir comanda solamente cuando la venta sea pendiente (Orden = 2)
          if (this.estatusVenta === 2) {
            this.printService.imprimirComanda(printData);
          }

          // 2. Abrir cajón físico (si está habilitado en este equipo) cuando el cobro incluya efectivo
          if (this.estatusVenta === 1) {
            const incluyeEfectivo = this.esPagoDividido
              ? this.pagosDivididos.some((p: any) => p.metodo_pago === 'efectivo' && Number(p.monto) > 0)
              : this.metodoPago === 'efectivo';
            if (incluyeEfectivo) {
              this.printService.abrirCajonFisico(false);
            }
          }

          // 3. Imprimir ticket de venta solo si es Completada (1) o Crédito (3)
          if (this.imprimeTicket && (this.estatusVenta === 1 || this.estatusVenta === 3)) {
            setTimeout(() => {
              this.printService.imprimirTicket(printData);
            }, 1000);

            // Si es una venta por canal externo (idCanalVenta != 1), imprimir el segundo ticket de canal
            if (this.idCanalVenta && this.idCanalVenta != 1) {
              const canalObj = this.canalesVenta.find(c => c.id == this.idCanalVenta);
              const canalPrintData: TicketData = {
                ...printData,
                canal_costo_tercero: data.venta.canal_costo_tercero || 0,
                canal_cargo_cliente: data.venta.canal_cargo_cliente || 0,
                descuenta_caja: canalObj ? (canalObj.descuenta_caja == 1 || canalObj.descuenta_caja === true) : false
              };
              setTimeout(() => {
                this.printService.imprimirTicketCanal(canalPrintData);
              }, 2000);
            }
          }
        } catch (printErr) {
          console.error('Error al imprimir comanda/ticket:', printErr);
        }
        this.resumenFinalizacion = null;
        this.ultimaVentaGuardada = data?.venta
          ? {
              ...data.venta,
              estatus: this.estatusVenta,
              metodo_pago: venta.metodo_pago,
              pagos: data.venta.pagos || venta.pagos || [],
              cliente: this.clienteSeleccionado || data.venta.cliente || null
            }
          : null;
        this.ultimaVentaFacturada = null;
        this.estatusVenta = this.estatusVentaPredeterminado;

        // Cerrar #pagoModal antes de abrir #finalizarModal para evitar modales y backdrops apilados
        if (pagoModalEl) {
          bootstrap.Modal.getInstance(pagoModalEl)?.hide();
        }
        setTimeout(() => {
          const finEl = document.getElementById('finalizarModal');
          if (finEl) {
            bootstrap.Modal.getOrCreateInstance(finEl).show();
          }
        }, 180);
      },
      error: (err) => {
        this.guardandoVenta = false;
        console.log('Error al registrar la venta:', err);
        const mensajeError = err.error?.message || 'Hubo un error al registrar la venta. Por favor, intente de nuevo.';
        Swal.fire({
          icon: 'error',
          title: 'Error al registrar venta',
          text: mensajeError
        });
      }
    });
  }

  finalizarVenta(){
    const fueOrdenPendiente = !!this.resumenFinalizacion?.esOrdenPendiente;
    this.resumenFinalizacion = null;
    this.ultimaVentaGuardada = null;
    this.ultimaVentaFacturada = null;
    this.ordenACobrar = null;
    this.cambio = 0;
    this.pago = 0;
    this.metodoPago = 'efectivo';
    this.esPagoDividido = false;
    this.pagosDivididos = [];
    this.pagosRegistradosFinalizados = [];

    if (!fueOrdenPendiente) {
      this.resetearFormulario();
      this.total = 0;
      this.subTotal = 0;
      this.iva = 0;
    }
  }

  resetearFormulario(): void {
    this.idCliente = null;
    this.clienteSeleccionado = null;
    this.carrito = [];
    this.notaAbiertaIdx = null;
    this.regalosOmitidos.clear();
    this.total = 0;
    this.notasVenta = '';
    this.iva = 0;
    this.extras = 0;
    this.descuentos = 0;
    this.idVentaEditando = null;
    this.folioEditando = null;
    this.ventaEditandoTieneComanda = false;
    this.autorizacionComandaPos = null;
    this.esPagoDividido = false;
    this.pagosDivididos = [];
    this.pagosRegistradosFinalizados = [];
    const comedor = this.canalesVenta.find((c: any) => c.id === 1);
    this.idCanalVenta = comedor ? comedor.id : null;
    this.formProd.reset({ idProducto: null, cantidad: 1 });

    if (this.route.snapshot.queryParams['editVentaId']) {
      this.router.navigate([], { queryParams: { editVentaId: null }, queryParamsHandling: 'merge' });
    }
  }

  getCanalVentaNombre(): string {
    if (!this.idCanalVenta) return 'Ninguno';
    const canal = this.canalesVenta.find(c => c.id === this.idCanalVenta);
    return canal ? canal.nombre : 'Ninguno';
  }

  get costoTotalCanal(): number {
    if (!this.idCanalVenta) return 0;
    const canal = this.canalesVenta.find(c => c.id === this.idCanalVenta);
    if (!canal) return 0;
    const costoFijo = parseFloat(canal.costo_fijo) || 0;
    const porcentajeComision = parseFloat(canal.porcentaje_comision) || 0;
    const comisionMonto = this.subTotal * (porcentajeComision / 100);
    return costoFijo + comisionMonto;
  }

  // Método para agregar productos rápidamente (100% local en RAM, 0 peticiones HTTP)
  agregarProductoRapido(producto: any): void {
    const existente = this.carrito.find(
      (i) => Number(i.id) === Number(producto.id) && !(i.notas || '').trim() && !i.esRegaloPromo && !i.precioAutorizado
    );

    if (existente) {
      existente.cantidad = Math.round(((Number(existente.cantidad) || 0) + 1) * 1000) / 1000;
    } else {
      this.carrito.unshift({
        ...producto,
        cantidad: 1,
        precio: Number(producto.precio) || 0,
        precio_base: Number(producto.precio) || 0,
        subtotal: Number(producto.precio) || 0,
        promocion: '',
        notas: '',
        precioAutorizado: false
      });
      if (this.notaAbiertaIdx !== null) {
        this.notaAbiertaIdx++;
      }
    }

    this.recalcularPreciosCarritoLocal();
  }

  decrementarCantidad(item:any){
    if (item.cantidad > 1) {
      const nuevaCant = item.cantidad - 1;
      if (this.requiereAutorizacionComandaParaItem(item, nuevaCant)) {
        this.solicitarAutorizacionEdicionComanda(
          `reducir la cantidad de "${item.nombre}" (de ${item.cantidad} a ${nuevaCant})`,
          () => {
            item.cantidad = nuevaCant;
            this.aplicarRecalculoSubtotal(item);
          }
        );
        return;
      }
      item.cantidad = nuevaCant;
    }
    this.aplicarRecalculoSubtotal(item);
  }

  incrementarCantidad(item:any){
    item.cantidad ++;
    this.actualizarSubtotal(item)
  }

  solicitarAutorizacionPrecio(item: any) {
    Swal.fire({
      title: 'Autorización de Supervisor',
      html: `
        <div class="mb-3" style="text-align: left;">
          <label for="swal-user" class="form-label font-weight-bold">Usuario Supervisor</label>
          <input id="swal-user" class="form-control" placeholder="Ingrese usuario">
        </div>
        <div class="mb-3" style="text-align: left;">
          <label for="swal-pass" class="form-label font-weight-bold">Contraseña</label>
          <input id="swal-pass" type="password" class="form-control" placeholder="Ingrese contraseña">
        </div>
        <div class="mb-3" style="text-align: left;">
          <label for="swal-price" class="form-label font-weight-bold">Nuevo Precio</label>
          <input id="swal-price" type="number" class="form-control" placeholder="0.00" value="${item.precio}">
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'Autorizar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#0d6efd',
      cancelButtonColor: '#6c757d',
      preConfirm: () => {
        const user = (document.getElementById('swal-user') as HTMLInputElement).value;
        const password = (document.getElementById('swal-pass') as HTMLInputElement).value;
        const price = parseFloat((document.getElementById('swal-price') as HTMLInputElement).value);

        if (!user || !password || isNaN(price) || price < 0) {
          Swal.showValidationMessage('Todos los campos son obligatorios y el precio debe ser mayor o igual a 0');
          return false;
        }

        return { user, password, price };
      }
    }).then((result) => {
      if (result.isConfirmed && result.value) {
        const { user, password, price } = result.value;
        const precioAntes = Number(item.precio) || 0;
        this.authService.autorizarPrecio({ user, password }).subscribe({
          next: (res: any) => {
            if (res.success) {
              if (item.precioAnteriorAutorizado === undefined || item.precioAnteriorAutorizado === null) {
                item.precioAnteriorAutorizado = precioAntes;
              }
              item.precio = price;
              item.precioAutorizado = true;
              item.idAutorizadorPrecio = res.autorizador_id || null;
              item.promocion = '';
              item.subtotal = item.cantidad * price;
              this.calcularTotal();
              Swal.fire({
                icon: 'success',
                title: 'Precio autorizado',
                text: `El precio de ${item.nombre} se actualizó a $${price}`,
                timer: 1500,
                showConfirmButton: false
              });
            } else {
              Swal.fire({
                icon: 'error',
                title: 'No autorizado',
                text: res.message || 'No se pudo autorizar el cambio de precio.'
              });
            }
          },
          error: (err) => {
            Swal.fire({
              icon: 'error',
              title: 'Error',
              text: 'Hubo un error al conectar con el servidor de autorización.'
            });
          }
        });
      }
    });
  }

  isDisabled(item: any): boolean { 
    if (typeof window === 'undefined') return false;
    const bloqueo = localStorage.getItem('bloqueoStock') || 'estricto';

    if (bloqueo === 'desactivado') {
      return false;
    }

    if (bloqueo === 'directo') {
      // Solo deshabilitar si es un producto directo que se inventaría y tiene stock < 1
      if (item.inventariar && !item.tiene_componentes) {
        return (item.stock_disponible || 0) < 1;
      }
      return false;
    }

    // estricto
    if (item.inventariar || item.tiene_componentes) {
      return (item.stock_disponible || 0) < 1;
    }
    return false;
  }

  cambiarTabMovil(tab: 'cliente' | 'productos' | 'carrito'): void {
    this.activeTabMovil = tab;
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  cargarPedidosPendientes(silencioso: boolean = false): void {
    if (!silencioso) {
      this.ordenSeleccionadaDetalle = null;
      this.productosDeOrdenSeleccionada = [];
    }
    if (this.cargandoPedidosEnVuelo) return;
    const idSucursalNum = parseInt(this.idSucursal, 10);
    if (!idSucursalNum) return;

    this.cargandoPedidosEnVuelo = true;
    this.posCache.obtenerOrdenesPendientes(idSucursalNum).subscribe({
      next: (res: any) => {
        this.cargandoPedidosEnVuelo = false;
        if (res && res.success) {
          this.ordenesPendientes = res.data || [];
          this.procesarNotificacionesPedidosListos(this.ordenesPendientes);
          if (this.ordenSeleccionadaDetalle !== null && !this.ordenesPendientes.some((o: any) => o.id === this.ordenSeleccionadaDetalle)) {
            this.ordenSeleccionadaDetalle = null;
            this.productosDeOrdenSeleccionada = [];
          }
        }
      },
      error: (err) => {
        this.cargandoPedidosEnVuelo = false;
        if (!silencioso) {
          console.error('Error al cargar pedidos pendientes en POS:', err);
        }
      }
    });
  }

  toggleSonidoAlertas(): void {
    this.notificacionesService.toggleSonido();
  }

  private procesarNotificacionesPedidosListos(ordenes: any[]): void {
    const listasActuales: Array<{ orden: any; comanda: any; keyId: number }> = [];

    for (const ord of ordenes) {
      const comandasListas = Array.isArray(ord?.comandas_listas) ? ord.comandas_listas : [];
      if (comandasListas.length > 0) {
        for (const cmd of comandasListas) {
          if (cmd?.id) {
            listasActuales.push({ orden: ord, comanda: cmd, keyId: Number(cmd.id) });
          }
        }
      } else if (ord?.comanda_enviada && ord?.comanda_estatus === 'listo' && ord?.id) {
        // Respaldo compatible si alguna respuesta no incluye comandas_listas
        listasActuales.push({
          orden: ord,
          comanda: {
            id: -Number(ord.id),
            numero_ronda: 1,
            folio: ord.comanda_folio || ord.folio,
            seccion_nombre: 'Cocina'
          },
          keyId: -Number(ord.id)
        });
      }
    }

    if (!this.ordenesPosInicializadas) {
      listasActuales.forEach((x) => this.comandasListasPosConocidasIds.add(x.keyId));
      this.ordenesPosInicializadas = true;
      return;
    }

    const recienListas = listasActuales.filter(
      (x) => !this.comandasListasPosConocidasIds.has(x.keyId)
    );
    listasActuales.forEach((x) => this.comandasListasPosConocidasIds.add(x.keyId));

    if (recienListas.length > 0) {
      const avisos: NuevaNotificacionPantalla[] = recienListas.map(({ orden, comanda }) => {
        const ronda = Number(comanda.numero_ronda) || 1;
        const seccion = comanda.seccion_nombre ? `${comanda.seccion_nombre} · ` : '';
        const totalFmt = Number(orden.total || 0).toFixed(2);
        return {
          tipo: 'comanda_lista',
          titulo: ronda > 1 ? 'Ronda preparada y lista' : 'Comanda preparada y lista',
          subtitulo: `${orden.folio || 'Pedido'} · ${orden.cliente || 'Cliente General'}`,
          detalle: `${seccion}Total $${totalFmt}`,
          badge: `Ronda #${ronda}`,
          accionLabel: 'Ver pedidos listos',
          onClick: () => this.abrirPedidosListosDesdeNotificacion()
        };
      });
      this.notificacionesService.notificarLote(avisos);
    }
  }

  private abrirPedidosListosDesdeNotificacion(): void {
    if (typeof document !== 'undefined') {
      const modalesAbiertos = Array.from(document.querySelectorAll('.modal.show'));
      const hayOtroModal = modalesAbiertos.some((m) => m.id !== 'pedidosPendientesModal');
      if (hayOtroModal) return;
      if (modalesAbiertos.some((m) => m.id === 'pedidosPendientesModal')) {
        this.tabPedidosPendientes = 'listos';
        return;
      }
    }
    this.tabPedidosPendientes = 'listos';
    this.abrirModalPedidosPendientes();
  }

  esOrdenEnPreparacion(ord: any): boolean {
    return !!ord?.comanda_enviada && (ord.comanda_estatus === 'pendiente' || ord.comanda_estatus === 'en_preparacion');
  }

  get ordenesDirectasPendientes(): any[] {
    return this.ordenesPendientes.filter(o => !o.comanda_enviada);
  }

  get ordenesPreparadasListas(): any[] {
    return this.ordenesPendientes.filter(o => !!o.comanda_enviada && !this.esOrdenEnPreparacion(o));
  }

  get ordenesListasPorCobrar(): any[] {
    return this.ordenesPendientes.filter(o => !this.esOrdenEnPreparacion(o));
  }

  get ordenesEnPreparacion(): any[] {
    return this.ordenesPendientes.filter(o => this.esOrdenEnPreparacion(o));
  }

  get ordenesMostradasModal(): any[] {
    if (this.tabPedidosPendientes === 'preparacion') {
      return this.ordenesEnPreparacion;
    }
    if (this.tabPedidosPendientes === 'ordenes') {
      return this.ordenesDirectasPendientes;
    }
    return this.ordenesPreparadasListas;
  }

  abrirModalPedidosPendientes(): void {
    if (this.ordenesPreparadasListas.length > 0) {
      this.tabPedidosPendientes = 'listos';
    } else if (this.ordenesDirectasPendientes.length > 0) {
      this.tabPedidosPendientes = 'ordenes';
    } else if (this.ordenesEnPreparacion.length > 0) {
      this.tabPedidosPendientes = 'preparacion';
    } else {
      this.tabPedidosPendientes = 'listos';
    }
    this.cargarPedidosPendientes(false);
    const modalElement = document.getElementById('pedidosPendientesModal');
    if (modalElement) {
      const modal = bootstrap.Modal.getOrCreateInstance(modalElement);
      modal.show();
    }
  }

  toggleDetalleOrden(ord: any): void {
    if (this.ordenSeleccionadaDetalle === ord.id) {
      this.ordenSeleccionadaDetalle = null;
      this.productosDeOrdenSeleccionada = [];
    } else {
      this.ordenSeleccionadaDetalle = ord.id;
      this.productosDeOrdenSeleccionada = [];
      this.cargandoDetalleOrden = true;
      this.ventasService.obtenerDetalleVenta(ord.id).subscribe({
        next: (res: any) => {
          this.cargandoDetalleOrden = false;
          if (res && res.success && res.data) {
            this.productosDeOrdenSeleccionada = res.data.productos || [];
          }
        },
        error: (err) => {
          this.cargandoDetalleOrden = false;
          console.error('Error al obtener detalle de la orden:', err);
        }
      });
    }
  }

  enviarOrdenACocina(orden: any): void {
    const modalContainer = document.getElementById('pedidosPendientesModal') || 'body';
    const esRondaAdicional = !!orden.comanda_enviada;
    Swal.fire({
      target: modalContainer,
      heightAuto: false,
      title: esRondaAdicional
        ? `Enviar productos nuevos de Orden #${orden.folio}`
        : `Enviar Orden #${orden.folio} a Preparación`,
      input: 'textarea',
      inputLabel: 'Nota para preparación (opcional)',
      inputValue: orden.notas || '',
      inputPlaceholder: 'Ej. Para entregar a las 3:00 PM, sin cebolla...',
      showCancelButton: true,
      confirmButtonColor: '#fd7e14',
      cancelButtonColor: '#6c757d',
      confirmButtonText: esRondaAdicional ? 'Enviar Nueva Ronda' : 'Enviar a Preparación',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        this.comandasService.crearDesdeVenta(orden.id, result.value).subscribe({
          next: (res: any) => {
            if (res && res.success) {
              this.cargarPedidosPendientes(true);
              Swal.fire({
                icon: res.sin_cambios ? 'info' : 'success',
                title: res.sin_cambios ? 'Sin cambios' : 'Enviada a preparación',
                text: res.message || 'La comanda ya aparece en el panel de preparación.',
                showConfirmButton: false,
                timer: 1800
              });
            } else {
              Swal.fire('Atención', res?.message || 'No se pudo enviar la orden a preparación.', 'warning');
            }
          },
          error: (err) => {
            console.error('Error al enviar orden a cocina:', err);
            Swal.fire('Error', err.error?.message || 'No se pudo enviar la orden a preparación.', 'error');
          }
        });
      }
    });
  }

  getComandaEstatusLabel(estatus: string | null): string {
    switch (estatus) {
      case 'pendiente': return 'Cocina: Pendiente';
      case 'en_preparacion': return 'Cocina: Preparando';
      case 'listo': return 'Cocina: Lista';
      case 'entregado': return 'Cocina: Entregada';
      default: return 'En cocina';
    }
  }

  getComandaBadgeClass(estatus: string | null): string {
    switch (estatus) {
      case 'pendiente': return 'bg-warning text-dark';
      case 'en_preparacion': return 'bg-primary text-white';
      case 'listo': return 'bg-success text-white';
      case 'entregado': return 'bg-secondary-subtle text-secondary';
      default: return 'bg-light text-dark';
    }
  }

  imprimirTicketCobroOrden(orden: any): void {
    if (!orden || !orden.id) return;
    this.ventasService.obtenerDetalleVenta(orden.id).subscribe({
      next: (res: any) => {
        if (res && res.success && res.data) {
          this.ejecutarImpresionTicketCobro(res.data);
        } else {
          Swal.fire('Error', 'No se pudo obtener el detalle de la cuenta para imprimir.', 'error');
        }
      },
      error: (err) => {
        console.error('Error al cargar detalle para ticket de cobro:', err);
        Swal.fire('Error', 'No se pudo cargar el detalle de la cuenta.', 'error');
      }
    });
  }

  imprimirTicketCobroActual(): void {
    if (!this.ordenACobrar) return;
    this.ejecutarImpresionTicketCobro(this.ordenACobrar);
  }

  private ejecutarImpresionTicketCobro(venta: any): void {
    try {
      const printData: TicketData = {
        folio: venta.folio,
        fecha: venta.fecha || new Date().toISOString(),
        cliente: venta.cliente ? venta.cliente.nombre : 'Cliente General',
        cajero: venta.user ? venta.user.name : (localStorage.getItem('userName') || 'Caja'),
        canal: venta.canal_venta ? venta.canal_venta.nombre : (venta.canalVenta ? venta.canalVenta.nombre : 'Comedor'),
        metodo_pago: 'por cobrar',
        subtotal: Number(venta.subtotal) || 0,
        descuentos: Number(venta.descuentos) || 0,
        extras: Number(venta.extras) || 0,
        iva: Number(venta.iva) || 0,
        total: Number(venta.total) || 0,
        notas: venta.notas || undefined,
        productos: (venta.productos || []).map((prod: any) => ({
          nombre: prod.nombre,
          cantidad: Number(prod.pivot?.cantidad ?? prod.cantidad) || 0,
          precio: Number(prod.pivot?.precio ?? prod.precio) || 0,
          total: Number(prod.pivot?.total ?? prod.total) || 0,
          promocion: prod.pivot?.promocion || prod.promocion
        }))
      };
      this.printService.imprimirTicketCobro(printData);
    } catch (printErr) {
      console.error('Error al imprimir ticket de cobro:', printErr);
      Swal.fire('Error', 'No se pudo generar el ticket de cobro.', 'error');
    }
  }

  iniciarCobroOrden(orden: any): void {
    this.ventasService.obtenerDetalleVenta(orden.id).subscribe({
      next: (res: any) => {
        if (res && res.success && res.data) {
          this.ordenACobrar = res.data;
          this.ventaDirectaSeleccionada = false;
          this.enviarAPreparacionAlGuardar = false;
          this.esPagoDividido = false;
          this.pagosDivididos = [];
          this.estatusVenta = 1;
          this.metodoPago = 'efectivo';
          this.pago = null;

          // Cerrar modal de pedidos pendientes
          const modalElement1 = document.getElementById('pedidosPendientesModal');
          if (modalElement1) {
            const modal1 = bootstrap.Modal.getInstance(modalElement1);
            modal1?.hide();
          }

          // Abrir el mismo modal de Cobro de Venta que al Finalizar Venta
          setTimeout(() => {
            const pagoModalEl = document.getElementById('pagoModal');
            if (pagoModalEl) {
              bootstrap.Modal.getOrCreateInstance(pagoModalEl).show();
            }
          }, 220);
        }
      },
      error: (err) => {
        console.error('Error al cargar detalle de orden en POS:', err);
        Swal.fire('Error', 'No se pudo cargar el detalle de la orden.', 'error');
      }
    });
  }

  procesarEntregaPos(): void {
    if (!this.ordenACobrar || this.guardandoVenta || this.entregandoOrdenPos) return;

    const ordenSnapshot = this.ordenACobrar;
    const totalOrden = Number(ordenSnapshot.total) || 0;
    const esCredito = this.estatusVenta === 3 || this.metodoPago === 'credito';

    if (esCredito) {
      const idCliOrd = Number(ordenSnapshot.idCliente || ordenSnapshot.cliente?.id || 0);
      if (!idCliOrd || idCliOrd === 1) {
        Swal.fire('Atención', 'Se requiere un cliente registrado para pasar la orden a crédito.', 'warning');
        return;
      }
      const cliObj = this.posCache.getCliente(idCliOrd) || ordenSnapshot.cliente;
      if (cliObj && cliObj.credito_disponible !== undefined && totalOrden > Number(cliObj.credito_disponible)) {
        Swal.fire('Límite Excedido', `La venta de ${totalOrden} excede el crédito disponible del cliente (${cliObj.credito_disponible}).`, 'error');
        return;
      }
    }

    if (this.esPagoDividido) {
      if (!this.esValidoPagoDividido()) {
        const restante = this.getSaldoRestanteDividido();
        if (restante > 0) {
          Swal.fire('Pago Incompleto', `Falta cubrir $${restante.toFixed(2)} para completar el total de la venta.`, 'warning');
        } else if (restante < 0) {
          Swal.fire('Monto Excedido', `La suma de métodos de pago excede el total por $${Math.abs(restante).toFixed(2)}.`, 'warning');
        } else {
          Swal.fire('Atención', 'Revise los montos ingresados en los métodos de pago.', 'warning');
        }
        return;
      }
    }

    const decryptedIdCaja = CryptoJS.AES.decrypt(localStorage.getItem('idCaja') || '', environment.secretKey).toString(CryptoJS.enc.Utf8);
    const idCajaNum = decryptedIdCaja ? parseInt(decryptedIdCaja, 10) : null;
    const metodoFinal = esCredito
      ? 'credito'
      : (this.esPagoDividido
          ? (this.pagosDivididos.length > 1 ? 'mixto' : this.pagosDivididos[0].metodo_pago)
          : this.metodoPago);

    const payload: any = {
      estatus: esCredito ? 3 : 1,
      metodo_pago: metodoFinal,
      idCaja: idCajaNum
    };

    if (!esCredito && this.esPagoDividido) {
      payload.pagos = this.pagosDivididos.map(p => ({
        metodo_pago: p.metodo_pago,
        monto: Number(p.monto),
        idCaja: idCajaNum
      }));
    }

    const pagosSnap = !esCredito && this.esPagoDividido ? JSON.parse(JSON.stringify(this.pagosDivididos)) : [];
    const pagoIngresado = Number(this.pago) || totalOrden;

    this.guardandoVenta = true;
    this.entregandoOrdenPos = true;

    this.ventasService.entregarOrden(ordenSnapshot.id, payload).subscribe({
      next: (res: any) => {
        this.guardandoVenta = false;
        this.entregandoOrdenPos = false;

        if (res && Array.isArray(res.stock_actualizado) && res.stock_actualizado.length > 0) {
          this.posCache.aplicarStockActualizado(
            res.stock_actualizado,
            this.productos,
            this.productosRapidos,
            (item) => this.isDisabled(item)
          );
          this.productos = [...this.productos];
          this.productosRapidos = [...this.productosRapidos];
        }
        if (res && res.cliente_actualizado) {
          const actualizado = this.posCache.aplicarClienteActualizado(res.cliente_actualizado, this.clientes);
          if (actualizado && Number(this.idCliente) === Number(actualizado.id)) {
            this.clienteSeleccionado = { ...actualizado };
          }
        }

        let pagoParaTicket = esCredito ? 0 : pagoIngresado;
        if (!esCredito && pagosSnap.length > 0) {
          this.cambio = this.getCambioDividido();
          this.pagosRegistradosFinalizados = pagosSnap;
          if (pagosSnap.length === 1 && pagosSnap[0].metodo_pago === 'efectivo') {
            pagoParaTicket = Number(pagosSnap[0].recibido) || totalOrden;
          } else {
            pagoParaTicket = totalOrden;
          }
        } else {
          this.cambio = esCredito
            ? 0
            : (metodoFinal === 'efectivo' ? Math.round(Math.max(0, pagoIngresado - totalOrden) * 100) / 100 : 0);
          this.pagosRegistradosFinalizados = [];
        }

        const productosOrden = (ordenSnapshot.productos || []).map((prod: any) => ({
          nombre: prod.nombre,
          cantidad: Number(prod.pivot?.cantidad ?? prod.cantidad) || 0,
          precio: Number(prod.pivot?.precio ?? prod.precio) || 0,
          total: Number(prod.pivot?.total ?? prod.total) || 0,
          subtotal: Number(prod.pivot?.total ?? prod.total) || 0,
          promocion: prod.pivot?.promocion || null,
          notas: prod.pivot?.notas || null
        }));

        const canalNombre = ordenSnapshot.canal_venta?.nombre
          || ordenSnapshot.canalVenta?.nombre
          || this.canalesVenta.find(c => c.id == ordenSnapshot.idCanalVenta)?.nombre
          || 'Comedor';

        // Imprimir ticket de venta y abrir cajón si hubo efectivo
        try {
          const printData: TicketData = {
            folio: ordenSnapshot.folio,
            fecha: ordenSnapshot.fecha,
            cliente: ordenSnapshot.cliente ? ordenSnapshot.cliente.nombre : 'Cliente General',
            cajero: localStorage.getItem('userName') || (ordenSnapshot.user ? ordenSnapshot.user.name : 'N/A'),
            canal: canalNombre,
            metodo_pago: metodoFinal,
            subtotal: Number(ordenSnapshot.subtotal) || 0,
            descuentos: Number(ordenSnapshot.descuentos) || 0,
            extras: Number(ordenSnapshot.extras) || 0,
            iva: Number(ordenSnapshot.iva) || 0,
            total: totalOrden,
            pago: pagoParaTicket,
            cambio: this.cambio,
            pagos: pagosSnap.length > 0 ? pagosSnap : undefined,
            notas: ordenSnapshot.notas,
            productos: productosOrden
          };

          if (!esCredito) {
            const incluyeEfectivo = pagosSnap.length > 0
              ? pagosSnap.some((p: any) => p.metodo_pago === 'efectivo' && Number(p.monto) > 0)
              : metodoFinal === 'efectivo';
            if (incluyeEfectivo) {
              this.printService.abrirCajonFisico(false);
            }
          }

          if (this.imprimeTicket) {
            setTimeout(() => {
              this.printService.imprimirTicket(printData);
            }, 600);
            if (ordenSnapshot.idCanalVenta && ordenSnapshot.idCanalVenta != 1) {
              const canalObj = this.canalesVenta.find(c => c.id == ordenSnapshot.idCanalVenta);
              const canalPrintData: TicketData = {
                ...printData,
                canal_costo_tercero: ordenSnapshot.canal_costo_tercero || 0,
                canal_cargo_cliente: ordenSnapshot.canal_cargo_cliente || 0,
                descuenta_caja: canalObj ? (canalObj.descuenta_caja == 1 || canalObj.descuenta_caja === true) : false
              };
              setTimeout(() => {
                this.printService.imprimirTicketCanal(canalPrintData);
              }, 1600);
            }
          }
        } catch (printErr) {
          console.error('Error al imprimir ticket de entrega en POS:', printErr);
        }

        // Preparar resumen para #finalizarModal sin tocar el carrito activo del POS
        this.resumenFinalizacion = {
          esOrdenPendiente: true,
          productos: productosOrden,
          canal: canalNombre,
          metodoPago: metodoFinal,
          pagos: pagosSnap,
          subTotal: Number(ordenSnapshot.subtotal) || 0,
          descuentos: Number(ordenSnapshot.descuentos) || 0,
          extras: Number(ordenSnapshot.extras) || 0,
          iva: Number(ordenSnapshot.iva) || 0,
          total: totalOrden,
          costoTotalCanal: Number(ordenSnapshot.canal_costo_tercero) || 0,
          pago: pagoParaTicket,
          cambio: this.cambio
        };

        const ventaEntregada = res?.venta || ordenSnapshot;
        this.ultimaVentaGuardada = {
          ...ventaEntregada,
          estatus: payload.estatus,
          metodo_pago: metodoFinal,
          pagos: ventaEntregada.pagos || payload.pagos || [],
          cliente: ventaEntregada.cliente || ordenSnapshot.cliente || null
        };
        this.ultimaVentaFacturada = null;
        this.ordenACobrar = null;
        this.estatusVenta = this.estatusVentaPredeterminado;

        this.cargarPedidosPendientes(true);

        Swal.fire({
          icon: 'success',
          title: 'Orden cobrada correctamente',
          showConfirmButton: false,
          timer: 1400
        });

        const pagoModalEl = document.getElementById('pagoModal');
        if (pagoModalEl) {
          bootstrap.Modal.getInstance(pagoModalEl)?.hide();
        }
        setTimeout(() => {
          const finEl = document.getElementById('finalizarModal');
          if (finEl) {
            bootstrap.Modal.getOrCreateInstance(finEl).show();
          }
        }, 180);
      },
      error: (err) => {
        this.guardandoVenta = false;
        this.entregandoOrdenPos = false;
        console.error('Error al completar la entrega en POS:', err);
        Swal.fire('Error', err.error?.message || 'Error al procesar el cobro de la orden.', 'error');
      }
    });
  }

  // =========================================================
  // FACTURACIÓN RÁPIDA CFDI 4.0 DESDE POS
  // =========================================================

  abrirModalFacturarPos(): void {
    if (!this.facturacionHabilitada || !this.ultimaVentaGuardada?.id) return;

    const v = this.ultimaVentaGuardada;
    const idCli = Number(v.cliente?.id || v.idCliente || 0);
    const cliCache = idCli ? (this.posCache.getCliente(idCli) || this.clientes.find(c => Number(c.id) === idCli)) : null;
    const cliFallback = (!idCli || idCli === Number(this.clienteSeleccionado?.id)) ? (this.clienteSeleccionado || {}) : {};
    const cli = { ...cliFallback, ...(v.cliente || {}), ...(cliCache || {}) };
    const esCredito = Number(v.estatus) === 3;
    let metodoBase = (v.metodo_pago || '').toLowerCase();
    if (metodoBase === 'mixto' && Array.isArray(v.pagos) && v.pagos.length > 0) {
      const mayor = [...v.pagos].sort((a: any, b: any) => (Number(b.monto) || 0) - (Number(a.monto) || 0))[0];
      metodoBase = (mayor?.metodo_pago || 'efectivo').toLowerCase();
    }
    let forma = '01';
    if (esCredito) forma = '99';
    else if (metodoBase.includes('transfer')) forma = '03';
    else if (metodoBase.includes('tarjeta')) forma = '04';
    else if (metodoBase.includes('cheque')) forma = '02';

    const emailCli = cli.email || cli.correo || '';
    this.facturaPosForm = {
      rfc: (cli.rfc || '').toUpperCase(),
      razon_social: (cli.razon_social || (cli.id && Number(cli.id) !== 1 ? cli.nombre : '') || '').toUpperCase(),
      codigo_postal: cli.codigo_postal || '',
      regimen_fiscal: cli.regimen_fiscal || '612',
      uso_cfdi: cli.uso_cfdi || 'G03',
      forma_pago: forma,
      metodo_pago: esCredito ? 'PPD' : 'PUE',
      email: emailCli,
      guardar_en_cliente: !!(cli.id && Number(cli.id) !== 1),
      enviar_correo: !!emailCli
    };

    const el = document.getElementById('facturarVentaPosModal');
    if (el) {
      bootstrap.Modal.getOrCreateInstance(el).show();
    }
  }

  onMetodoPagoPosCfdiChange(): void {
    if (this.facturaPosForm.metodo_pago === 'PPD') {
      this.facturaPosForm.forma_pago = '99';
    } else if (this.facturaPosForm.forma_pago === '99') {
      this.facturaPosForm.forma_pago = '01';
    }
  }

  timbrarVentaPos(): void {
    if (!this.ultimaVentaGuardada?.id) return;

    const rfc = this.facturaPosForm.rfc.trim().toUpperCase();
    const razon = this.facturaPosForm.razon_social.trim().toUpperCase();
    const cp = this.facturaPosForm.codigo_postal.trim();

    if (rfc.length < 12 || rfc.length > 13) {
      Swal.fire('RFC inválido', 'El RFC debe tener 12 o 13 caracteres.', 'warning');
      return;
    }
    if (!razon) {
      Swal.fire('Atención', 'Captura la Razón Social o Nombre fiscal del receptor.', 'warning');
      return;
    }
    if (!/^\d{5}$/.test(cp)) {
      Swal.fire('Código Postal inválido', 'El C.P. fiscal del receptor debe tener 5 dígitos.', 'warning');
      return;
    }

    this.timbrandoPos = true;
    const payload = {
      rfc,
      razon_social: razon,
      codigo_postal: cp,
      regimen_fiscal: this.facturaPosForm.regimen_fiscal,
      uso_cfdi: this.facturaPosForm.uso_cfdi,
      forma_pago: this.facturaPosForm.forma_pago,
      metodo_pago: this.facturaPosForm.metodo_pago,
      email: this.facturaPosForm.email.trim() || null,
      guardar_en_cliente: this.facturaPosForm.guardar_en_cliente,
      enviar_correo: this.facturaPosForm.enviar_correo && !!this.facturaPosForm.email.trim()
    };

    this.facturacionService.timbrarVenta(this.ultimaVentaGuardada.id, payload).subscribe({
      next: (res: any) => {
        this.timbrandoPos = false;
        if (res && res.success) {
          this.ultimaVentaFacturada = res.data;

          // Sincronizar en caché RAM los datos fiscales recién guardados del cliente
          const idCli = Number(this.ultimaVentaGuardada?.cliente?.id || this.ultimaVentaGuardada?.idCliente || 0);
          if (payload.guardar_en_cliente && idCli && idCli !== 1) {
            const actualizado = this.posCache.actualizarDatosFiscalesCliente(idCli, {
              rfc: payload.rfc,
              razon_social: payload.razon_social,
              codigo_postal: payload.codigo_postal,
              regimen_fiscal: payload.regimen_fiscal,
              uso_cfdi: payload.uso_cfdi,
              email: payload.email
            }, this.clientes);
            if (actualizado) {
              if (this.ultimaVentaGuardada) {
                this.ultimaVentaGuardada.cliente = { ...actualizado };
              }
              if (Number(this.idCliente) === idCli) {
                this.clienteSeleccionado = { ...actualizado };
              }
            }
          }

          const el = document.getElementById('facturarVentaPosModal');
          if (el) bootstrap.Modal.getInstance(el)?.hide();

          Swal.fire({
            icon: 'success',
            title: 'Factura Timbrada',
            html: `<div class="small">UUID: <code>${res.data?.uuid || 'Generado'}</code></div>`,
            showDenyButton: true,
            showCancelButton: true,
            confirmButtonText: 'Descargar PDF',
            denyButtonText: 'Descargar XML',
            cancelButtonText: 'Cerrar',
            confirmButtonColor: '#dc3545',
            denyButtonColor: '#0d6efd'
          }).then((act) => {
            if (act.isConfirmed && res.data?.id) {
              this.descargarCfdiPos('pdf');
            } else if (act.isDenied && res.data?.id) {
              this.descargarCfdiPos('xml');
            }
          });
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo timbrar la venta.', 'warning');
        }
      },
      error: (err) => {
        this.timbrandoPos = false;
        Swal.fire('Error al timbrar', err?.error?.message || 'No se pudo timbrar con Facturama.', 'error');
      }
    });
  }

  descargarCfdiPos(formato: 'pdf' | 'xml'): void {
    const f = this.ultimaVentaFacturada;
    if (!f?.id) return;
    this.facturacionService.descargarArchivo(f.id, formato).subscribe({
      next: (blob: Blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `CFDI_${f.uuid || ('F' + f.id)}.${formato}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      },
      error: async (err) => {
        const msg = await this.facturacionService.leerErrorBlob(err, `No se pudo descargar el ${formato.toUpperCase()}.`);
        Swal.fire('Error', msg, 'error');
      }
    });
  }
}
