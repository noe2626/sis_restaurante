import { Component, Inject, OnDestroy, OnInit, PLATFORM_ID, ViewChild } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { NgSelectComponent } from '@ng-select/ng-select';
import { interval, Observable, Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import CryptoJS from 'crypto-js';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../services/auth.service';
import { PermisosService } from '../../../services/permisos.service';
import { ManualAyudaService } from '../../../services/manual-ayuda.service';
import { AsistenciaService, TerminalKioscoInfo } from '../../../services/asistencia.service';
import { BloqueoPantallaService } from '../../../services/bloqueo-pantalla.service';
import { ComandasService } from '../../../services/comandas.service';
import { PosCacheService } from '../../../services/pos-cache.service';
import { ProductosService } from '../../../services/productos.service';
import { PrintService, TicketData } from '../../../services/print.service';
import { ConfiguracionSistemaService } from '../../../services/configuracion-sistema.service';
import { NotificacionesPantallaService, NuevaNotificacionPantalla } from '../../../services/notificaciones-pantalla.service';

declare var bootstrap: any;

@Component({
  selector: 'app-comandero',
  templateUrl: './comandero.component.html',
  styleUrl: './comandero.component.css'
})
export class ComanderoComponent implements OnInit, OnDestroy {
  idSucursal: number = 0;
  sucursalNombre: string = '';
  roleId: number = 0;
  userName: string = '';

  // Tablero en vivo
  cajaAbierta: boolean = true;
  mesas: any[] = [];
  cuentasAbiertas: any[] = [];
  cuentasLibres: any[] = [];
  reservacionesHoy: any[] = [];
  ultimaActualizacion: Date | null = null;
  cargandoTablero: boolean = false;
  cargandoCatalogo: boolean = false;
  syncSegundos: number = 30;

  // Catálogo en RAM (vía PosCacheService)
  productos: any[] = [];
  productosRapidos: any[] = [];
  categorias: any[] = [];
  categoriaActiva: 'rapidos' | 'todos' | number = 'rapidos';
  clientes: any[] = [];
  canalesVenta: any[] = [];
  manejaIva: boolean = false;

  colores = [
    'rgba(76, 175, 80, 0.22)',
    'rgba(33, 150, 243, 0.22)',
    'rgba(255, 152, 0, 0.22)',
    'rgba(156, 39, 176, 0.22)',
    'rgba(0, 150, 136, 0.22)',
    'rgba(233, 30, 99, 0.22)',
    'rgba(121, 85, 72, 0.22)',
    'rgba(96, 125, 139, 0.22)'
  ];

  // Detalle de cuenta seleccionada
  cuentaActiva: any = null;
  editandoReferencia: boolean = false;
  referenciaEditInput: string = '';
  guardandoReferencia: boolean = false;

  // Modal de Nueva Comanda (abrir cuenta o agregar ronda)
  modoModal: 'nueva_cuenta' | 'nueva_ronda' = 'nueva_cuenta';
  mesaSeleccionadaParaAbrir: any = null;
  reservacionActivaParaAbrir: any = null;
  idMesaReservaSeleccionada: number | null = null;
  referenciaInput: string = '';
  referenciaEditable: boolean = true;
  idClienteInput: number | null = null;
  idCanalVentaInput: number | null = 1;
  notasComandaInput: string = '';

  // División de cuentas desde la ronda inicial (en nueva_cuenta)
  dividirDesdeInicio: boolean = false;
  subcuentasIniciales: Array<{ nombre: string; idCliente: number | null }> = [];
  subcuentaActivaIdx: number = 0;

  // Controles de interfaz compacta del modal de comanda
  mostrarOpcionesCuenta: boolean = false;
  notaAbiertaIdx: number | null = null;
  tabMovilComanda: 'catalogo' | 'ronda' = 'catalogo';
  ultimoProductoAgregadoId: number | null = null;
  private flashAgregadoTimer: any = null;

  @ViewChild('buscadorProdSelect') buscadorProdSelect?: NgSelectComponent;

  productoBuscadorId: number | null = null;
  carritoComanda: Array<{
    id: number;
    nombre: string;
    cantidad: number;
    precio: number;
    precio_base: number;
    subtotal: number;
    promocion: string;
    notas: string;
    subcuentaIdx: number;
    esRegaloPromo?: boolean;
    idPromocionRegalo?: number;
    subtotalSinPromo?: number;
    piezasGratis?: number;
  }> = [];
  regalosOmitidosComanda = new Set<number>();
  enviandoComanda: boolean = false;
  cerrandoCuenta: boolean = false;

  // Modal de Dividir Cuenta existente
  dividiendoCuenta: boolean = false;
  dividirSubcuentas: Array<{ referencia: string; idCliente: number | null }> = [];
  dividirLineas: Array<{
    idComandaProducto: number;
    ronda: number;
    seccion: string;
    nombre: string;
    cantidadOriginal: number;
    precio: number;
    totalOriginal: number;
    asignaciones: number[];
  }> = [];

  // Modal de Transferir / Mover Cuenta o Productos
  transfiriendoCuenta: boolean = false;
  transferirModo: 'cuenta_completa' | 'productos' = 'cuenta_completa';
  transferirTipoDestino: 'cuenta_existente' | 'mesa_libre' | 'nueva_libre' = 'cuenta_existente';
  transferirIdCuentaDestino: number | null = null;
  transferirIdMesaDestino: number | null = null;
  transferirReferenciaDestino: string = '';
  transferirLineas: Array<{
    idComandaProducto: number;
    idComanda: number;
    ronda: number;
    seccion: string;
    nombre: string;
    cantidadOriginal: number;
    precio: number;
    totalOriginal: number;
    cantidadMover: number;
  }> = [];

  private pollSub: Subscription | null = null;
  private tableroEnVuelo: boolean = false;
  private inicializadoTablero: boolean = false;
  private comandasListasConocidasIds = new Set<number>();
  private onVisibilityChangeHandler = () => {
    if (typeof document !== 'undefined' && !document.hidden && this.idSucursal) {
      this.cargarTablero(false);
    }
  };

  terminalChecador$: Observable<TerminalKioscoInfo | null>;
  sonidoActivo$: Observable<boolean>;

  constructor(
    private comandasService: ComandasService,
    private posCache: PosCacheService,
    private productosService: ProductosService,
    private printService: PrintService,
    private configService: ConfiguracionSistemaService,
    private authService: AuthService,
    private permisosService: PermisosService,
    private manualAyudaService: ManualAyudaService,
    private asistenciaService: AsistenciaService,
    private bloqueoService: BloqueoPantallaService,
    private notificacionesService: NotificacionesPantallaService,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    this.terminalChecador$ = this.asistenciaService.terminalAutorizada$;
    this.sonidoActivo$ = this.notificacionesService.sonidoActivo$;
  }

  toggleSonidoAlertas(): void {
    this.notificacionesService.toggleSonido();
  }

  abrirAyuda(): void {
    this.manualAyudaService.abrirManualContextual('comandero');
  }

  abrirChecadorKiosco(): void {
    this.asistenciaService.abrirVentanaKiosco();
  }

  abrirPuntoDeVenta(): void {
    this.asistenciaService.abrirPuntoDeVenta();
  }

  get puedeBloquearPantalla(): boolean {
    return this.roleId === 1 || this.roleId === 2;
  }

  bloquearPantalla(): void {
    this.bloqueoService.bloquear();
  }

  get homeRoute(): string | null {
    return this.permisosService.getHomeRouteFromFullscreen('comandero');
  }

  canAccess(key: string): boolean {
    return this.permisosService.canAccess(key);
  }

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.idSucursal = parseInt(localStorage.getItem('idSucursal') || '0', 10);
      this.sucursalNombre = localStorage.getItem('sucursal') || '';
      this.userName = localStorage.getItem('userName') || '';
      const encTipo = localStorage.getItem('idTipo') || '';
      if (encTipo) {
        try {
          this.roleId = parseInt(CryptoJS.AES.decrypt(encTipo, environment.secretKey).toString(CryptoJS.enc.Utf8), 10) || 0;
        } catch {
          this.roleId = 0;
        }
      }
      if (this.idSucursal) {
        this.syncSegundos = this.configService.getConfigSync().intervalo_sync_segundos || 30;
        this.cargarCatalogo(false);
        this.cargarTablero(true);
        // Polling silencioso configurable para reflejar estados de preparación y mesas
        this.pollSub = interval(this.syncSegundos * 1000).subscribe(() => {
          this.cargarTablero(false);
        });
        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', this.onVisibilityChangeHandler);
        }
      }
    }
  }

  ngOnDestroy(): void {
    if (this.pollSub) {
      this.pollSub.unsubscribe();
      this.pollSub = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChangeHandler);
    }
    this.posCache.clear();
  }

  logout(): void {
    this.bloqueoService.limpiarBloqueo();
    this.authService.logout().subscribe({
      next: () => this.clearSessionAndRedirect(),
      error: () => this.clearSessionAndRedirect()
    });
  }

  private clearSessionAndRedirect(): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('userToken');
      localStorage.removeItem('idUsuario');
      localStorage.removeItem('idTipo');
      localStorage.removeItem('userPermisos');
      localStorage.removeItem('idSucursal');
      localStorage.removeItem('sucursal');
      localStorage.removeItem('direccionSucursal');
      localStorage.removeItem('telefonoSucursal');
      localStorage.removeItem('manejaIva');
      localStorage.removeItem('calculaIvaPos');
      localStorage.removeItem('imprimeTicket');
      localStorage.removeItem('bloqueoStock');
      localStorage.removeItem('idCaja');
      localStorage.removeItem('caja');
      localStorage.removeItem('anchoTicketCaja');
    }
    this.router.navigate(['/login']);
  }

  get totalMesasOcupadas(): number {
    return this.mesas.filter((m) => m.ocupada).length;
  }

  get totalComandasListas(): number {
    return this.cuentasAbiertas.reduce((sum, c) => sum + (c.listas_count || 0), 0);
  }

  get totalCarritoComanda(): number {
    return this.carritoComanda.reduce((sum, item) => sum + (Number(item.subtotal) || 0), 0);
  }

  get totalUnidadesCarrito(): number {
    const sum = this.carritoComanda.reduce((acc, item) => acc + (Number(item.cantidad) || 0), 0);
    return Math.round(sum * 100) / 100;
  }

  getCantidadEnCarrito(idProducto: number): number {
    const pid = Number(idProducto);
    const total = this.carritoComanda
      .filter((i) => Number(i.id) === pid)
      .reduce((acc, i) => acc + (Number(i.cantidad) || 0), 0);
    return Math.round(total * 100) / 100;
  }

  get cuentasDeMesaActiva(): any[] {
    if (!this.cuentaActiva || !this.cuentaActiva.idMesa) return [];
    return this.cuentasAbiertas.filter((c) => c.idMesa === this.cuentaActiva.idMesa);
  }

  get otrasCuentasAbiertas(): any[] {
    if (!this.cuentaActiva) return [];
    return this.cuentasAbiertas.filter((c) => c.id !== this.cuentaActiva.id);
  }

  get mesasParaTransferir(): any[] {
    return this.mesas;
  }

  getSubtotalSubcuentaInicial(idx: number): number {
    return this.carritoComanda
      .filter((i) => i.subcuentaIdx === idx)
      .reduce((sum, i) => sum + (Number(i.subtotal) || 0), 0);
  }

  getCountSubcuentaInicial(idx: number): number {
    return this.carritoComanda.filter((i) => i.subcuentaIdx === idx).length;
  }

  cargarCatalogo(esManual: boolean = false): void {
    if (!this.idSucursal || this.cargandoCatalogo) return;
    this.cargandoCatalogo = true;

    this.posCache.initPos(this.idSucursal, null).subscribe({
      next: (res) => {
        this.cargandoCatalogo = false;
        if (!res || !res.success || !res.data) return;

        const data = res.data;
        if (data.sucursal) {
          this.manejaIva = data.sucursal.manejaIva === 1 || data.sucursal.manejaIva === true;
          localStorage.setItem('direccionSucursal', data.sucursal.direccion || '');
          localStorage.setItem('telefonoSucursal', data.sucursal.telefono || '');
          localStorage.setItem('manejaIva', (data.sucursal.manejaIva ?? 0).toString());
          localStorage.setItem('calculaIvaPos', (data.sucursal.calculaIvaPos ?? 0).toString());
          localStorage.setItem('bloqueoStock', data.sucursal.bloqueoStock || 'estricto');
        }

        this.productos = (data.productos || []).map((p: any) => ({
          ...p,
          imagenUrl: this.productosService.resolveImagenUrl(p.imagen),
          imagenError: false,
          disabled: this.isDisabled(p)
        }));

        this.productosRapidos = (data.productos_rapidos || []).map((p: any) => ({
          ...p,
          imagenUrl: this.productosService.resolveImagenUrl(p.imagen),
          imagenError: false,
          disabled: this.isDisabled(p)
        }));

        this.categorias = (data.categorias || []).filter((cat: any) =>
          this.productos.some((p: any) => Number(p.idCategoria) === Number(cat.id))
        );
        if (typeof this.categoriaActiva === 'number' && !this.categorias.some((c: any) => Number(c.id) === this.categoriaActiva)) {
          this.categoriaActiva = 'rapidos';
        }

        this.clientes = data.clientes || [];
        this.canalesVenta = (data.canales_venta || []).filter((c: any) => c.activo === 1 || c.activo === true);

        if (esManual) {
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: 'Catálogo actualizado',
            showConfirmButton: false,
            timer: 1400
          });
        }
      },
      error: (err) => {
        this.cargandoCatalogo = false;
        console.error('Error al cargar catálogo en comandero:', err);
      }
    });
  }

  cargarTablero(mostrarSpinner: boolean = false): void {
    if (!this.idSucursal || this.tableroEnVuelo) return;
    this.tableroEnVuelo = true;
    if (mostrarSpinner) {
      this.cargandoTablero = true;
    }

    this.comandasService.tableroMesero(this.idSucursal).subscribe({
      next: (res: any) => {
        this.tableroEnVuelo = false;
        this.cargandoTablero = false;
        if (res && res.success && res.data) {
          this.cajaAbierta = res.data.caja_abierta !== false;
          this.mesas = res.data.mesas || [];
          const nuevasCuentas = res.data.cuentas_abiertas || [];
          this.cuentasAbiertas = nuevasCuentas;
          this.cuentasLibres = res.data.cuentas_libres || [];
          this.reservacionesHoy = res.data.reservaciones_hoy || [];
          this.ultimaActualizacion = new Date();

          this.procesarNotificacionesComandasListas(nuevasCuentas);

          // Mantener sincronizado el modal de detalle si está abierto
          if (this.cuentaActiva) {
            const actualizada = this.cuentasAbiertas.find((c) => c.id === this.cuentaActiva.id);
            if (actualizada) {
              this.cuentaActiva = actualizada;
            } else {
              this.cuentaActiva = null;
            }
          }
        }
      },
      error: (err) => {
        this.tableroEnVuelo = false;
        this.cargandoTablero = false;
        console.error('Error al cargar tablero de comandas:', err);
      }
    });
  }

  private procesarNotificacionesComandasListas(cuentas: any[]): void {
    const listasActuales: Array<{ cuenta: any; comanda: any }> = [];
    for (const cuenta of cuentas) {
      const comandas = Array.isArray(cuenta?.comandas) ? cuenta.comandas : [];
      for (const cmd of comandas) {
        if (cmd?.estatus === 'listo' && cmd?.id) {
          listasActuales.push({ cuenta, comanda: cmd });
        }
      }
    }

    if (!this.inicializadoTablero) {
      listasActuales.forEach((x) => this.comandasListasConocidasIds.add(Number(x.comanda.id)));
      this.inicializadoTablero = true;
      return;
    }

    const recienListas = listasActuales.filter(
      (x) => !this.comandasListasConocidasIds.has(Number(x.comanda.id))
    );
    listasActuales.forEach((x) => this.comandasListasConocidasIds.add(Number(x.comanda.id)));

    if (recienListas.length > 0) {
      const avisos: NuevaNotificacionPantalla[] = recienListas.map(({ cuenta, comanda }) => {
        const ronda = Number(comanda.numero_ronda) || 1;
        const destino = cuenta.mesa_nombre || cuenta.referencia || 'Cuenta';
        const seccion = comanda.seccion_nombre ? ` · ${comanda.seccion_nombre}` : '';
        const clienteExtra = cuenta.cliente_nombre && cuenta.cliente_nombre !== 'Cliente General'
          ? `${cuenta.cliente_nombre} · `
          : '';
        return {
          tipo: 'comanda_lista',
          titulo: ronda > 1 ? 'Ronda preparada y lista' : 'Comanda preparada y lista',
          subtitulo: `${destino}${seccion}`,
          detalle: `${clienteExtra}Folio ${comanda.folio || ''}`,
          badge: `Ronda #${ronda}`,
          accionLabel: 'Ver cuenta',
          onClick: () => this.abrirCuentaDesdeNotificacion(Number(cuenta.id))
        };
      });
      this.notificacionesService.notificarLote(avisos);
    }
  }

  private abrirCuentaDesdeNotificacion(idCuenta: number): void {
    const cuenta = this.cuentasAbiertas.find((c) => Number(c.id) === idCuenta);
    if (!cuenta) return;

    if (typeof document !== 'undefined') {
      const modalesAbiertos = Array.from(document.querySelectorAll('.modal.show'));
      const hayOtroModal = modalesAbiertos.some((m) => m.id !== 'detalleCuentaModal');
      if (hayOtroModal) return;
      if (modalesAbiertos.some((m) => m.id === 'detalleCuentaModal')) {
        this.seleccionarCuentaEnDetalle(cuenta);
        return;
      }
    }
    this.abrirDetalleCuenta(cuenta);
  }

  onClickMesa(mesa: any): void {
    if (mesa.ocupada && mesa.cuentas && mesa.cuentas.length > 0) {
      this.abrirDetalleCuenta(mesa.cuentas[0]);
    } else if (mesa.ocupada && mesa.cuenta) {
      this.abrirDetalleCuenta(mesa.cuenta);
    } else {
      this.abrirModalNuevaCuenta(mesa);
    }
  }

  abrirModalNuevaCuenta(mesa: any | null, esAdicionalEnMesa: boolean = false, omitirAvisoReserva: boolean = false): void {
    if (!this.cajaAbierta) {
      Swal.fire(
        'Caja cerrada',
        'No hay ninguna caja abierta en esta sucursal. Solicita abrir una caja en el POS antes de levantar comandas.',
        'warning'
      );
      return;
    }

    // Aviso si se intenta abrir una cuenta en una mesa con reservación próxima (<= 1 hora)
    if (mesa && mesa.reservacion_proxima && !esAdicionalEnMesa && !omitirAvisoReserva) {
      const r = mesa.reservacion_proxima;
      const tiempoTxt = r.minutos_faltantes > 0
        ? `en <strong>${r.minutos_faltantes} min</strong>`
        : (r.minutos_faltantes === 0 ? '<strong>en este momento</strong>' : `hace <strong>${Math.abs(r.minutos_faltantes)} min</strong>`);
      const notaHtml = r.notas ? `<div class="small text-muted mt-1"><i class="bi bi-chat-left-text me-1"></i>${r.notas}</div>` : '';

      Swal.fire({
        icon: 'warning',
        title: `Mesa reservada (${r.hora})`,
        html: `
          <div class="text-start small bg-light border rounded-3 p-3">
            <div><strong>Mesa:</strong> ${mesa.nombre}</div>
            <div><strong>Reservación a nombre de:</strong> ${r.nombre_cliente}</div>
            <div><strong>Horario:</strong> ${r.hora} (${tiempoTxt}) • <strong>${r.personas}</strong> persona(s)</div>
            ${r.telefono ? `<div><strong>Teléfono:</strong> ${r.telefono}</div>` : ''}
            ${notaHtml}
          </div>
          <p class="small text-muted mt-3 mb-0">¿Llegó el cliente de la reservación o deseas abrir la mesa para otro cliente?</p>
        `,
        showDenyButton: true,
        showCancelButton: true,
        confirmButtonColor: '#198754',
        denyButtonColor: '#0d6efd',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'Abrir cuenta de reservación',
        denyButtonText: 'Otro cliente',
        cancelButtonText: 'Cancelar'
      }).then((result) => {
        if (result.isConfirmed) {
          this.abrirCuentaDesdeReservacion(r, mesa);
        } else if (result.isDenied) {
          this.abrirModalNuevaCuenta(mesa, esAdicionalEnMesa, true);
        }
      });
      return;
    }

    this.modoModal = 'nueva_cuenta';
    this.mesaSeleccionadaParaAbrir = mesa;
    this.reservacionActivaParaAbrir = null;
    this.idMesaReservaSeleccionada = mesa ? mesa.id : null;
    const abiertasEnMesa = mesa
      ? this.cuentasAbiertas.filter((c) => c.idMesa === mesa.id).length
      : 0;

    if (mesa) {
      this.referenciaInput = (esAdicionalEnMesa || abiertasEnMesa > 0)
        ? `${mesa.nombre} - Cuenta ${abiertasEnMesa + 1}`
        : mesa.nombre;
      this.referenciaEditable = true;
    } else {
      this.referenciaInput = '';
      this.referenciaEditable = true;
    }

    this.idClienteInput = null;
    const comedor = this.canalesVenta.find((c) => c.id === 1);
    this.idCanalVentaInput = comedor ? comedor.id : (this.canalesVenta[0]?.id || null);
    this.notasComandaInput = '';
    this.productoBuscadorId = null;
    this.carritoComanda = [];
    this.regalosOmitidosComanda.clear();

    this.dividirDesdeInicio = false;
    this.subcuentasIniciales = [];
    this.subcuentaActivaIdx = 0;
    this.mostrarOpcionesCuenta = false;
    this.notaAbiertaIdx = null;
    this.tabMovilComanda = 'catalogo';
    this.limpiarBuscadorProducto();

    this.mostrarModal('nuevaComandaModal');
  }

  abrirModalReservacionesHoy(): void {
    this.mostrarModal('reservacionesHoyModal');
  }

  abrirCuentaDesdeReservacion(reserva: any, mesaPrevia: any | null = null): void {
    if (!this.cajaAbierta) {
      Swal.fire(
        'Caja cerrada',
        'No hay ninguna caja abierta en esta sucursal. Solicita abrir una caja en el POS antes de levantar comandas.',
        'warning'
      );
      return;
    }

    const mesaObj = mesaPrevia || (reserva.idMesa ? this.mesas.find((m) => m.id === reserva.idMesa) || null : null);

    this.modoModal = 'nueva_cuenta';
    this.reservacionActivaParaAbrir = reserva;
    this.mesaSeleccionadaParaAbrir = mesaObj;
    this.idMesaReservaSeleccionada = mesaObj ? mesaObj.id : null;
    this.referenciaInput = mesaObj
      ? `${mesaObj.nombre} - ${reserva.nombre_cliente}`
      : reserva.nombre_cliente;
    this.referenciaEditable = true;
    this.idClienteInput = reserva.idCliente || null;
    const comedor = this.canalesVenta.find((c) => c.id === 1);
    this.idCanalVentaInput = comedor ? comedor.id : (this.canalesVenta[0]?.id || null);
    this.notasComandaInput = reserva.notas || '';
    this.productoBuscadorId = null;
    this.carritoComanda = [];
    this.regalosOmitidosComanda.clear();
    this.dividirDesdeInicio = false;
    this.subcuentasIniciales = [];
    this.subcuentaActivaIdx = 0;
    this.mostrarOpcionesCuenta = false;
    this.notaAbiertaIdx = null;
    this.tabMovilComanda = 'catalogo';
    this.limpiarBuscadorProducto();

    this.ocultarModal('reservacionesHoyModal');
    setTimeout(() => {
      this.mostrarModal('nuevaComandaModal');
    }, 200);
  }

  onMesaReservaChange(): void {
    if (!this.reservacionActivaParaAbrir) return;
    const mesaObj = this.idMesaReservaSeleccionada
      ? this.mesas.find((m) => m.id === this.idMesaReservaSeleccionada) || null
      : null;
    this.mesaSeleccionadaParaAbrir = mesaObj;
    this.referenciaInput = mesaObj
      ? `${mesaObj.nombre} - ${this.reservacionActivaParaAbrir.nombre_cliente}`
      : this.reservacionActivaParaAbrir.nombre_cliente;
  }

  abrirOtraCuentaEnMismaMesa(): void {
    if (!this.cuentaActiva || !this.cuentaActiva.idMesa) return;
    const mesaObj = this.mesas.find((m) => m.id === this.cuentaActiva.idMesa) || {
      id: this.cuentaActiva.idMesa,
      nombre: this.cuentaActiva.mesa_nombre || this.cuentaActiva.referencia
    };
    this.ocultarModal('detalleCuentaModal');
    setTimeout(() => {
      this.abrirModalNuevaCuenta(mesaObj, true);
    }, 250);
  }

  toggleDividirDesdeInicio(): void {
    if (this.dividirDesdeInicio) {
      const base = (this.referenciaInput || this.mesaSeleccionadaParaAbrir?.nombre || 'Cuenta').trim();
      const abiertasEnMesa = this.mesaSeleccionadaParaAbrir
        ? this.cuentasAbiertas.filter((c) => c.idMesa === this.mesaSeleccionadaParaAbrir.id).length
        : 0;
      const inicio = abiertasEnMesa + 1;
      this.subcuentasIniciales = [
        { nombre: `${base} - Cuenta ${inicio}`, idCliente: this.idClienteInput },
        { nombre: `${base} - Cuenta ${inicio + 1}`, idCliente: null }
      ];
      this.subcuentaActivaIdx = 0;
      for (const item of this.carritoComanda) {
        item.subcuentaIdx = 0;
      }
    } else {
      this.subcuentasIniciales = [];
      this.subcuentaActivaIdx = 0;
      for (const item of this.carritoComanda) {
        item.subcuentaIdx = 0;
      }
    }
  }

  agregarSubcuentaInicial(): void {
    const base = (this.referenciaInput || this.mesaSeleccionadaParaAbrir?.nombre || 'Cuenta').trim();
    const abiertasEnMesa = this.mesaSeleccionadaParaAbrir
      ? this.cuentasAbiertas.filter((c) => c.idMesa === this.mesaSeleccionadaParaAbrir.id).length
      : 0;
    const num = abiertasEnMesa + this.subcuentasIniciales.length + 1;
    this.subcuentasIniciales.push({
      nombre: `${base} - Cuenta ${num}`,
      idCliente: null
    });
    this.subcuentaActivaIdx = this.subcuentasIniciales.length - 1;
  }

  eliminarSubcuentaInicial(idx: number): void {
    if (this.subcuentasIniciales.length <= 2) return;
    this.subcuentasIniciales.splice(idx, 1);
    for (const item of this.carritoComanda) {
      if (item.subcuentaIdx === idx) {
        item.subcuentaIdx = 0;
      } else if (item.subcuentaIdx > idx) {
        item.subcuentaIdx -= 1;
      }
    }
    if (this.subcuentaActivaIdx >= this.subcuentasIniciales.length) {
      this.subcuentaActivaIdx = this.subcuentasIniciales.length - 1;
    }
  }

  abrirDetalleCuenta(cuenta: any): void {
    this.cuentaActiva = cuenta;
    this.editandoReferencia = false;
    this.referenciaEditInput = '';
    this.mostrarModal('detalleCuentaModal');
  }

  seleccionarCuentaEnDetalle(cuenta: any): void {
    this.cuentaActiva = cuenta;
    this.editandoReferencia = false;
    this.referenciaEditInput = '';
  }

  iniciarEdicionReferencia(): void {
    if (!this.cuentaActiva) return;
    this.referenciaEditInput = this.cuentaActiva.referencia || '';
    this.editandoReferencia = true;
  }

  cancelarEdicionReferencia(): void {
    this.editandoReferencia = false;
    this.referenciaEditInput = '';
  }

  guardarReferenciaCuenta(): void {
    if (!this.cuentaActiva || this.guardandoReferencia) return;
    const nuevaRef = (this.referenciaEditInput || '').trim();
    if (!nuevaRef) {
      Swal.fire({
        icon: 'warning',
        title: 'Referencia requerida',
        text: 'Escribe un nombre o referencia para identificar esta cuenta.',
        target: document.getElementById('detalleCuentaModal') || 'body',
        heightAuto: false
      });
      return;
    }

    this.guardandoReferencia = true;
    this.comandasService.actualizarCuenta(this.cuentaActiva.id, { referencia: nuevaRef }).subscribe({
      next: (res: any) => {
        this.guardandoReferencia = false;
        if (res && res.success) {
          this.cuentaActiva.referencia = nuevaRef;
          this.editandoReferencia = false;
          this.cargarTablero(false);
        } else {
          Swal.fire({
            icon: 'warning',
            title: 'Atención',
            text: res?.message || 'No se pudo actualizar la referencia.',
            target: document.getElementById('detalleCuentaModal') || 'body',
            heightAuto: false
          });
        }
      },
      error: (err) => {
        this.guardandoReferencia = false;
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text: err.error?.message || 'Error al actualizar la referencia de la cuenta.',
          target: document.getElementById('detalleCuentaModal') || 'body',
          heightAuto: false
        });
      }
    });
  }

  getEtiquetaCortaCuenta(cuenta: any, mesaNombre?: string): string {
    const ref = (cuenta?.referencia || '').trim();
    if (!ref) return 'Cuenta';
    if (mesaNombre) {
      const prefijoGuion = `${mesaNombre} - `;
      if (ref.toLowerCase().startsWith(prefijoGuion.toLowerCase())) {
        return ref.substring(prefijoGuion.length).trim() || ref;
      }
    }
    return ref;
  }

  tieneReferenciaPersonalizada(cuenta: any, mesaNombre?: string): boolean {
    const ref = (cuenta?.referencia || '').trim().toLowerCase();
    const mesa = (mesaNombre || '').trim().toLowerCase();
    return !!ref && ref !== mesa;
  }

  abrirModalNuevaRonda(): void {
    if (!this.cuentaActiva) return;
    if (!this.cajaAbierta) {
      Swal.fire(
        'Caja cerrada',
        'No hay ninguna caja abierta en esta sucursal. Solicita abrir caja antes de enviar nuevas comandas.',
        'warning'
      );
      return;
    }
    this.modoModal = 'nueva_ronda';
    this.mesaSeleccionadaParaAbrir = null;
    this.reservacionActivaParaAbrir = null;
    this.idMesaReservaSeleccionada = null;
    this.referenciaInput = this.cuentaActiva.referencia;
    this.idClienteInput = this.cuentaActiva.idCliente || null;
    this.idCanalVentaInput = this.cuentaActiva.idCanalVenta || 1;
    this.notasComandaInput = '';
    this.productoBuscadorId = null;
    this.carritoComanda = [];
    this.regalosOmitidosComanda.clear();
    this.mostrarOpcionesCuenta = false;
    this.notaAbiertaIdx = null;
    this.tabMovilComanda = 'catalogo';
    this.limpiarBuscadorProducto();

    this.ocultarModal('detalleCuentaModal');
    setTimeout(() => {
      this.mostrarModal('nuevaComandaModal');
    }, 250);
  }

  get clienteModalNombre(): string {
    if (!this.idClienteInput) return 'Cliente General';
    const found = this.clientes.find((c) => c.id === this.idClienteInput);
    return found ? found.nombre : 'Cliente General';
  }

  get canalModalNombre(): string {
    if (!this.idCanalVentaInput) return 'Comedor';
    const found = this.canalesVenta.find((c) => c.id === this.idCanalVentaInput);
    return found ? found.nombre : 'Comedor';
  }

  toggleNotaItem(idx: number): void {
    this.notaAbiertaIdx = this.notaAbiertaIdx === idx ? null : idx;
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

  seleccionarCategoriaCmd(cat: 'rapidos' | 'todos' | number): void {
    this.categoriaActiva = cat;
  }

  customSearch(term: string, item: any): boolean {
    term = term.toLowerCase();
    const codigoMatch = item.codigo && item.codigo.toLowerCase().includes(term);
    const nombreMatch = item.nombre && item.nombre.toLowerCase().includes(term);
    const catMatch = item.categoria_nombre && item.categoria_nombre.toLowerCase().includes(term);
    return nombreMatch || codigoMatch || catMatch;
  }

  private limpiarBuscadorProducto(): void {
    this.productoBuscadorId = null;
    setTimeout(() => {
      this.productoBuscadorId = null;
      if (this.buscadorProdSelect) {
        this.buscadorProdSelect.clearModel();
        this.buscadorProdSelect.searchTerm = '';
        this.buscadorProdSelect.close();
        this.buscadorProdSelect.blur();
      }
    }, 0);
  }

  agregarProductoDesdeBuscador(): void {
    const selectedId = this.productoBuscadorId;
    if (!selectedId) return;
    const prod = this.posCache.getProducto(selectedId) || this.productos.find((p) => p.id == selectedId);
    if (prod) {
      this.agregarProductoAComanda(prod);
    }
    this.limpiarBuscadorProducto();
  }

  agregarProductoAComanda(prod: any, event?: Event): void {
    if (event?.currentTarget && typeof (event.currentTarget as HTMLElement).blur === 'function') {
      (event.currentTarget as HTMLElement).blur();
    }
    if (!prod || prod.disabled) return;

    const subIdx = this.dividirDesdeInicio ? this.subcuentaActivaIdx : 0;
    const existente = this.carritoComanda.find(
      (i) => Number(i.id) === Number(prod.id) && i.subcuentaIdx === subIdx && !(i.notas || '').trim() && !i.esRegaloPromo
    );

    if (existente) {
      existente.cantidad = Math.round(((Number(existente.cantidad) || 0) + 1) * 1000) / 1000;
    } else {
      this.carritoComanda.unshift({
        id: prod.id,
        nombre: prod.nombre,
        cantidad: 1,
        precio: Number(prod.precio) || 0,
        precio_base: Number(prod.precio) || 0,
        subtotal: Number(prod.precio) || 0,
        promocion: '',
        notas: '',
        subcuentaIdx: subIdx
      });
    }

    this.recalcularCarritoComandaCompleto();

    // Confirmación visual breve sin dejar la tarjeta seleccionada
    this.ultimoProductoAgregadoId = Number(prod.id);
    if (this.flashAgregadoTimer) {
      clearTimeout(this.flashAgregadoTimer);
    }
    this.flashAgregadoTimer = setTimeout(() => {
      this.ultimoProductoAgregadoId = null;
    }, 260);
  }

  onClienteModalChange(): void {
    this.recalcularCarritoComandaCompleto();
  }

  incrementarItem(item: any): void {
    if (item.esRegaloPromo) return;
    item.cantidad = (Number(item.cantidad) || 0) + 1;
    this.recalcularCarritoComandaCompleto();
  }

  decrementarItem(item: any): void {
    if (item.esRegaloPromo) return;
    if ((Number(item.cantidad) || 0) > 1) {
      item.cantidad = Number(item.cantidad) - 1;
      this.recalcularCarritoComandaCompleto();
    }
  }

  recalcularItemComanda(_item?: any): void {
    this.recalcularCarritoComandaCompleto();
  }

  private recalcularCarritoComandaCompleto(): void {
    this.posCache.aplicarPromocionesACarrito(
      this.carritoComanda,
      this.idSucursal,
      this.idClienteInput,
      {
        regalosOmitidos: this.regalosOmitidosComanda,
        subcuentaActivaIdx: this.dividirDesdeInicio ? this.subcuentaActivaIdx : 0,
        esComandero: true
      }
    );
    if (this.notaAbiertaIdx !== null && this.notaAbiertaIdx >= this.carritoComanda.length) {
      this.notaAbiertaIdx = null;
    }
  }

  eliminarItemComanda(index: number): void {
    const item = this.carritoComanda[index];
    this.carritoComanda.splice(index, 1);
    if (item?.esRegaloPromo && item.idPromocionRegalo) {
      this.regalosOmitidosComanda.add(Number(item.idPromocionRegalo));
    }
    if (this.notaAbiertaIdx === index) {
      this.notaAbiertaIdx = null;
    } else if (this.notaAbiertaIdx !== null && this.notaAbiertaIdx > index) {
      this.notaAbiertaIdx--;
    }
    this.recalcularCarritoComandaCompleto();
  }

  enviarComandaACocina(): void {
    if (this.enviandoComanda) return;
    if (this.carritoComanda.length === 0) {
      Swal.fire('Comanda vacía', 'Agrega al menos un producto para enviar a preparación.', 'warning');
      return;
    }

    if (this.modoModal === 'nueva_cuenta') {
      const referencia = (this.referenciaInput || '').trim();
      if (!this.mesaSeleccionadaParaAbrir && !referencia && !this.dividirDesdeInicio) {
        Swal.fire('Falta referencia', 'Escribe un nombre o referencia para la cuenta (ej. Barra, Para llevar).', 'warning');
        return;
      }

      let payload: any;
      if (this.dividirDesdeInicio && this.subcuentasIniciales.length >= 2) {
        const cuentasConProductos = this.subcuentasIniciales
          .map((sub, idx) => ({
            referencia: (sub.nombre || '').trim() || `Cuenta ${idx + 1}`,
            idCliente: sub.idCliente || this.idClienteInput || null,
            productos: this.carritoComanda
              .filter((i) => i.subcuentaIdx === idx)
              .map((i) => ({
                idProducto: i.id,
                cantidad: i.cantidad,
                precio: i.precio,
                total: i.subtotal,
                promocion: i.promocion || null,
                notas: i.notas || null
              }))
          }))
          .filter((c) => c.productos.length > 0);

        if (cuentasConProductos.length === 0) {
          Swal.fire('Comanda vacía', 'Asigna al menos un producto a alguna cuenta.', 'warning');
          return;
        }

        payload = {
          idSucursal: this.idSucursal,
          idMesa: this.mesaSeleccionadaParaAbrir ? this.mesaSeleccionadaParaAbrir.id : null,
          idReservacion: this.reservacionActivaParaAbrir ? this.reservacionActivaParaAbrir.id : null,
          referencia: referencia || this.mesaSeleccionadaParaAbrir?.nombre || 'Cuenta',
          idCliente: this.idClienteInput || null,
          idCanalVenta: this.idCanalVentaInput || 1,
          notas_comanda: this.notasComandaInput || null,
          cuentas_divididas: cuentasConProductos
        };
      } else {
        payload = {
          idSucursal: this.idSucursal,
          idMesa: this.mesaSeleccionadaParaAbrir ? this.mesaSeleccionadaParaAbrir.id : null,
          idReservacion: this.reservacionActivaParaAbrir ? this.reservacionActivaParaAbrir.id : null,
          referencia: referencia || this.mesaSeleccionadaParaAbrir?.nombre,
          idCliente: this.idClienteInput || null,
          idCanalVenta: this.idCanalVentaInput || 1,
          notas_comanda: this.notasComandaInput || null,
          productos: this.carritoComanda.map((i) => ({
            idProducto: i.id,
            cantidad: i.cantidad,
            precio: i.precio,
            total: i.subtotal,
            promocion: i.promocion || null,
            notas: i.notas || null
          }))
        };
      }

      this.enviandoComanda = true;
      this.comandasService.abrirCuenta(payload).subscribe({
        next: (res: any) => {
          this.enviandoComanda = false;
          if (res && res.success) {
            this.ocultarModal('nuevaComandaModal');
            this.cargarTablero(false);
            Swal.fire({
              icon: 'success',
              title: 'Comanda enviada',
              text: res.message || '',
              showConfirmButton: false,
              timer: 1800
            });
          } else {
            Swal.fire('Atención', res?.message || 'No se pudo enviar la comanda.', 'warning');
          }
        },
        error: (err) => {
          this.enviandoComanda = false;
          Swal.fire('Error', err.error?.message || 'Error al abrir la cuenta.', 'error');
        }
      });
    } else if (this.cuentaActiva) {
      const payload = {
        notas_comanda: this.notasComandaInput || null,
        productos: this.carritoComanda.map((i) => ({
          idProducto: i.id,
          cantidad: i.cantidad,
          precio: i.precio,
          total: i.subtotal,
          promocion: i.promocion || null,
          notas: i.notas || null
        }))
      };

      this.enviandoComanda = true;
      this.comandasService.agregarComanda(this.cuentaActiva.id, payload).subscribe({
        next: (res: any) => {
          this.enviandoComanda = false;
          if (res && res.success) {
            this.ocultarModal('nuevaComandaModal');
            this.cargarTablero(false);
            Swal.fire({
              icon: 'success',
              title: 'Nueva ronda enviada',
              text: res.message || '',
              showConfirmButton: false,
              timer: 1800
            });
          } else {
            Swal.fire('Atención', res?.message || 'No se pudo agregar la comanda.', 'warning');
          }
        },
        error: (err) => {
          this.enviandoComanda = false;
          Swal.fire('Error', err.error?.message || 'Error al agregar comanda.', 'error');
        }
      });
    }
  }

  marcarComandaEntregada(comanda: any): void {
    this.comandasService.actualizarEstatus(comanda.id, 'entregado').subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.cargarTablero(false);
        }
      },
      error: (err) => {
        console.error('Error al marcar entregada:', err);
      }
    });
  }

  get esAdminOSupervisor(): boolean {
    return this.roleId === 1 || this.roleId === 2;
  }

  private solicitarMotivoYAutorizacionCancelacion(titulo: string, descripcion: string): Promise<any | null> {
    const requiereCredenciales = !this.esAdminOSupervisor;
    const modalTarget = document.getElementById('detalleCuentaModal') || 'body';

    const camposSupervisor = requiereCredenciales
      ? `
        <div class="alert alert-warning py-2 px-3 small text-start mb-3">
          <i class="bi bi-shield-lock-fill me-1"></i>
          <strong>Autorización requerida:</strong> Un Administrador o Supervisor debe autorizar esta cancelación.
        </div>
        <div class="mb-2 text-start">
          <label for="swal-sup-user" class="form-label small fw-bold mb-1">Usuario Admin / Supervisor *</label>
          <input id="swal-sup-user" type="text" class="form-control form-control-sm" placeholder="Usuario autorizador" autocomplete="off">
        </div>
        <div class="mb-2 text-start">
          <label for="swal-sup-pass" class="form-label small fw-bold mb-1">Contraseña *</label>
          <input id="swal-sup-pass" type="password" class="form-control form-control-sm" placeholder="Contraseña" autocomplete="new-password">
        </div>
      `
      : '';

    return Swal.fire({
      title: titulo,
      html: `
        <p class="small text-muted mb-3">${descripcion}</p>
        ${camposSupervisor}
        <div class="text-start">
          <label for="swal-cancel-motivo" class="form-label small fw-bold mb-1">Motivo de cancelación *</label>
          <textarea id="swal-cancel-motivo" class="form-control form-control-sm" rows="2" placeholder="Ej. Error de captura, cliente se retiró..."></textarea>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Confirmar cancelación',
      cancelButtonText: 'Volver',
      focusConfirm: false,
      target: modalTarget,
      heightAuto: false,
      preConfirm: () => {
        const motivo = ((document.getElementById('swal-cancel-motivo') as HTMLTextAreaElement)?.value || '').trim();
        if (motivo.length < 3) {
          Swal.showValidationMessage('Escribe un motivo válido (mínimo 3 caracteres).');
          return false;
        }
        if (requiereCredenciales) {
          const autorizador_user = ((document.getElementById('swal-sup-user') as HTMLInputElement)?.value || '').trim();
          const autorizador_password = (document.getElementById('swal-sup-pass') as HTMLInputElement)?.value || '';
          if (!autorizador_user || !autorizador_password) {
            Swal.showValidationMessage('Ingresa el usuario y contraseña de un Administrador o Supervisor.');
            return false;
          }
          return { motivo, autorizador_user, autorizador_password };
        }
        return { motivo };
      }
    }).then((result) => (result.isConfirmed ? result.value : null));
  }

  cancelarComanda(comanda: any): void {
    this.solicitarMotivoYAutorizacionCancelacion(
      `¿Cancelar Ronda #${comanda.numero_ronda}?`,
      `Se cancelará la comanda <strong>${comanda.folio}</strong> y dejará de sumarse a la cuenta.`
    ).then((payload) => {
      if (payload) {
        this.comandasService.cancelarComanda(comanda.id, payload).subscribe({
          next: (res: any) => {
            if (res && res.success) {
              this.cargarTablero(false);
              Swal.fire({
                icon: 'success',
                title: 'Ronda cancelada',
                showConfirmButton: false,
                timer: 1300
              });
            } else {
              Swal.fire('Atención', res?.message || 'No se pudo cancelar la comanda.', 'warning');
            }
          },
          error: (err) => {
            Swal.fire({
              icon: 'error',
              title: 'No autorizado / Error',
              text: err.error?.message || 'Error al cancelar la comanda.',
              target: document.getElementById('detalleCuentaModal') || 'body',
              heightAuto: false
            });
          }
        });
      }
    });
  }

  imprimirTicketCobroCuenta(): void {
    if (!this.cuentaActiva) return;
    const productosConsolidados: Array<{ nombre: string; cantidad: number; precio: number; total: number; promocion?: string }> = [];
    for (const cmd of this.cuentaActiva.comandas || []) {
      if (cmd.estatus === 'cancelada') continue;
      for (const p of cmd.productos || []) {
        productosConsolidados.push({
          nombre: p.nombre,
          cantidad: Number(p.cantidad) || 0,
          precio: Number(p.precio) || 0,
          total: Number(p.total) || 0,
          promocion: p.promocion || undefined
        });
      }
    }

    if (productosConsolidados.length === 0) {
      Swal.fire('Sin productos', 'Esta cuenta no tiene productos activos para imprimir.', 'warning');
      return;
    }

    const ticketData: TicketData = {
      folio: `CTA-${this.cuentaActiva.id}`,
      referencia: this.cuentaActiva.referencia,
      fecha: new Date().toISOString(),
      cliente: this.cuentaActiva.cliente_nombre || 'Cliente General',
      cajero: this.cuentaActiva.mesero || (localStorage.getItem('userName') || 'Mesero'),
      canal: this.cuentaActiva.canal_nombre || 'Comedor',
      metodo_pago: 'por cobrar',
      subtotal: Number(this.cuentaActiva.subtotal) || 0,
      descuentos: 0,
      extras: Number(this.cuentaActiva.extras) || 0,
      iva: Number(this.cuentaActiva.iva) || 0,
      total: Number(this.cuentaActiva.total) || 0,
      notas: this.cuentaActiva.notas || undefined,
      productos: productosConsolidados
    };

    this.printService.imprimirTicketCobro(ticketData);
  }

  cerrarCuentaYEnviarACaja(): void {
    if (!this.cuentaActiva || this.cerrandoCuenta) return;

    const enCocina = (this.cuentaActiva.pendientes_count || 0) + (this.cuentaActiva.en_preparacion_count || 0);
    const listasPorEntregar = this.cuentaActiva.listas_count || 0;
    const avisos: string[] = [];
    if (enCocina > 0) {
      avisos.push(`<strong>${enCocina} comanda(s)</strong> en preparación`);
    }
    if (listasPorEntregar > 0) {
      avisos.push(`<strong>${listasPorEntregar} comanda(s)</strong> pendientes de entregar`);
    }
    const avisoCocina =
      avisos.length > 0
        ? `<div class="alert alert-warning py-2 small mt-2 mb-0"><i class="bi bi-exclamation-triangle me-1"></i>Aún hay ${avisos.join(' y ')}.</div>`
        : '';

    Swal.fire({
      title: `¿Cerrar "${this.cuentaActiva.referencia}"?`,
      html: `Se generará <strong>1 sola Orden de Venta</strong> en el POS por <strong>$${Number(this.cuentaActiva.total).toFixed(2)}</strong> con todas las rondas activas y se liberará la mesa.${avisoCocina}`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#198754',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Sí, enviar a caja',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed && this.cuentaActiva) {
        this.cerrandoCuenta = true;
        this.comandasService.cerrarCuenta(this.cuentaActiva.id).subscribe({
          next: (res: any) => {
            this.cerrandoCuenta = false;
            if (res && res.success) {
              this.ocultarModal('detalleCuentaModal');
              this.cuentaActiva = null;
              this.cargarTablero(false);
              Swal.fire({
                icon: 'success',
                title: 'Cuenta enviada a caja',
                text: res.message || 'La orden de venta ya está disponible en Pedidos Pendientes del POS.',
                confirmButtonColor: '#198754'
              });
            } else {
              Swal.fire('Atención', res?.message || 'No se pudo cerrar la cuenta.', 'warning');
            }
          },
          error: (err) => {
            this.cerrandoCuenta = false;
            Swal.fire('Error', err.error?.message || 'Error al cerrar la cuenta.', 'error');
          }
        });
      }
    });
  }

  cancelarCuentaCompleta(): void {
    if (!this.cuentaActiva) return;

    this.solicitarMotivoYAutorizacionCancelacion(
      `¿Cancelar cuenta "${this.cuentaActiva.referencia}"?`,
      'Se cancelarán todas sus comandas y se liberará la mesa sin generar orden de venta.'
    ).then((payload) => {
      if (payload && this.cuentaActiva) {
        this.comandasService.cancelarCuenta(this.cuentaActiva.id, payload).subscribe({
          next: (res: any) => {
            if (res && res.success) {
              this.ocultarModal('detalleCuentaModal');
              this.cuentaActiva = null;
              this.cargarTablero(false);
              Swal.fire({
                icon: 'success',
                title: 'Cuenta cancelada',
                showConfirmButton: false,
                timer: 1400
              });
            } else {
              Swal.fire('Atención', res?.message || 'No se pudo cancelar la cuenta.', 'warning');
            }
          },
          error: (err) => {
            Swal.fire({
              icon: 'error',
              title: 'No autorizado / Error',
              text: err.error?.message || 'Error al cancelar la cuenta.',
              target: document.getElementById('detalleCuentaModal') || 'body',
              heightAuto: false
            });
          }
        });
      }
    });
  }

  // =========================================================================
  // DIVIDIR CUENTA EXISTENTE (SEPARAR EN SUBCUENTAS O CERRAR TODAS A CAJA)
  // =========================================================================
  abrirModalDividirCuenta(): void {
    if (!this.cuentaActiva) return;

    const lineas: typeof this.dividirLineas = [];
    for (const cmd of this.cuentaActiva.comandas || []) {
      if (cmd.estatus === 'cancelada') continue;
      for (const prod of cmd.productos || []) {
        const cant = Number(prod.cantidad) || 0;
        lineas.push({
          idComandaProducto: prod.id,
          ronda: cmd.numero_ronda,
          seccion: cmd.seccion_nombre || 'Cocina',
          nombre: prod.nombre,
          cantidadOriginal: cant,
          precio: Number(prod.precio) || 0,
          totalOriginal: Number(prod.total) || 0,
          asignaciones: [cant, 0]
        });
      }
    }

    if (lineas.length === 0) {
      Swal.fire('Sin productos', 'Esta cuenta no tiene productos activos para dividir.', 'warning');
      return;
    }

    const base = this.cuentaActiva.referencia;
    this.dividirSubcuentas = [
      { referencia: `${base} - Cuenta 1`, idCliente: this.cuentaActiva.idCliente || null },
      { referencia: `${base} - Cuenta 2`, idCliente: null }
    ];
    this.dividirLineas = lineas;

    this.ocultarModal('detalleCuentaModal');
    setTimeout(() => {
      this.mostrarModal('dividirCuentaModal');
    }, 250);
  }

  agregarSubcuentaDivision(): void {
    const base = this.cuentaActiva ? this.cuentaActiva.referencia : 'Cuenta';
    const num = this.dividirSubcuentas.length + 1;
    this.dividirSubcuentas.push({
      referencia: `${base} - Cuenta ${num}`,
      idCliente: null
    });
    for (const l of this.dividirLineas) {
      l.asignaciones.push(0);
    }
  }

  eliminarSubcuentaDivision(idx: number): void {
    if (this.dividirSubcuentas.length <= 2) return;
    this.dividirSubcuentas.splice(idx, 1);
    for (const l of this.dividirLineas) {
      const devuelto = Number(l.asignaciones[idx]) || 0;
      l.asignaciones.splice(idx, 1);
      l.asignaciones[0] = this.roundQty((Number(l.asignaciones[0]) || 0) + devuelto);
    }
  }

  dividirEnPartesIguales(): void {
    const n = this.dividirSubcuentas.length;
    if (n < 2) return;
    for (const l of this.dividirLineas) {
      const orig = l.cantidadOriginal;
      const baseParte = Math.floor((orig / n) * 1000) / 1000;
      let acumulado = 0;
      for (let i = 0; i < n; i++) {
        if (i === n - 1) {
          l.asignaciones[i] = this.roundQty(orig - acumulado);
        } else {
          l.asignaciones[i] = this.roundQty(baseParte);
          acumulado = this.roundQty(acumulado + l.asignaciones[i]);
        }
      }
    }
  }

  asignarLineaCompletaASubcuenta(linea: any, targetIdx: number): void {
    for (let i = 0; i < linea.asignaciones.length; i++) {
      linea.asignaciones[i] = i === targetIdx ? linea.cantidadOriginal : 0;
    }
  }

  ajustarCantidadDivision(linea: any, subIdx: number, delta: number): void {
    const actual = Number(linea.asignaciones[subIdx]) || 0;
    const restante = this.getRestanteLineaDivision(linea);
    let nuevo = this.roundQty(actual + delta);
    if (nuevo < 0) nuevo = 0;
    if (delta > 0 && nuevo > this.roundQty(actual + restante)) {
      nuevo = this.roundQty(actual + restante);
    }
    linea.asignaciones[subIdx] = nuevo;
  }

  getAsignadoLineaDivision(linea: any): number {
    const sum = linea.asignaciones.reduce((acc: number, q: number) => acc + (Number(q) || 0), 0);
    return this.roundQty(sum);
  }

  getRestanteLineaDivision(linea: any): number {
    return this.roundQty(linea.cantidadOriginal - this.getAsignadoLineaDivision(linea));
  }

  lineaDivisionValida(linea: any): boolean {
    return Math.abs(this.getRestanteLineaDivision(linea)) <= 0.005;
  }

  getSubtotalSubcuentaDivision(subIdx: number): number {
    let total = 0;
    for (const l of this.dividirLineas) {
      const q = Number(l.asignaciones[subIdx]) || 0;
      if (q > 0 && l.cantidadOriginal > 0) {
        total += (q / l.cantidadOriginal) * l.totalOriginal;
      }
    }
    return Math.round(total * 100) / 100;
  }

  get divisionListaParaConfirmar(): boolean {
    if (this.dividirSubcuentas.length < 2 || this.dividirLineas.length === 0) return false;
    const todasCuadradas = this.dividirLineas.every((l) => this.lineaDivisionValida(l));
    if (!todasCuadradas) return false;
    let conItems = 0;
    for (let i = 0; i < this.dividirSubcuentas.length; i++) {
      const tiene = this.dividirLineas.some((l) => (Number(l.asignaciones[i]) || 0) > 0.0005);
      if (tiene) conItems++;
    }
    return conItems >= 2;
  }

  confirmarDivisionCuenta(accion: 'separar' | 'cerrar_todas'): void {
    if (!this.cuentaActiva || this.dividiendoCuenta || !this.divisionListaParaConfirmar) return;

    const subcuentasPayload = this.dividirSubcuentas
      .map((sub, idx) => ({
        referencia: (sub.referencia || '').trim() || `Cuenta ${idx + 1}`,
        idCliente: sub.idCliente || null,
        items: this.dividirLineas
          .filter((l) => (Number(l.asignaciones[idx]) || 0) > 0.0005)
          .map((l) => ({
            idComandaProducto: l.idComandaProducto,
            cantidad: this.roundQty(Number(l.asignaciones[idx]))
          }))
      }))
      .filter((s) => s.items.length > 0);

    if (subcuentasPayload.length < 2) {
      Swal.fire('Atención', 'Asigna productos al menos a 2 cuentas para poder dividir.', 'warning');
      return;
    }

    const ejecutar = () => {
      this.dividiendoCuenta = true;
      this.comandasService.dividirCuenta(this.cuentaActiva.id, {
        accion,
        subcuentas: subcuentasPayload
      }).subscribe({
        next: (res: any) => {
          this.dividiendoCuenta = false;
          if (res && res.success) {
            this.ocultarModal('dividirCuentaModal');
            if (accion === 'cerrar_todas') {
              this.cuentaActiva = null;
            }
            this.cargarTablero(false);
            Swal.fire({
              icon: 'success',
              title: accion === 'cerrar_todas' ? 'Cuentas divididas y enviadas a caja' : 'Cuenta dividida',
              text: res.message || '',
              confirmButtonColor: '#198754'
            });
          } else {
            Swal.fire('Atención', res?.message || 'No se pudo dividir la cuenta.', 'warning');
          }
        },
        error: (err) => {
          this.dividiendoCuenta = false;
          Swal.fire('Error', err.error?.message || 'Error al dividir la cuenta.', 'error');
        }
      });
    };

    if (accion === 'cerrar_todas') {
      Swal.fire({
        title: `¿Dividir y enviar ${subcuentasPayload.length} órdenes a caja?`,
        text: 'Se generará 1 Orden de Venta independiente en el POS por cada cuenta y se liberará la mesa.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#198754',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'Sí, dividir y enviar a caja',
        cancelButtonText: 'Cancelar',
        target: document.getElementById('dividirCuentaModal') || 'body',
        heightAuto: false
      }).then((r) => {
        if (r.isConfirmed) ejecutar();
      });
    } else {
      ejecutar();
    }
  }

  // =========================================================================
  // TRANSFERIR / MOVER CUENTA COMPLETA O PRODUCTOS A OTRA MESA / BARRA / CUENTA
  // =========================================================================
  abrirModalTransferirCuenta(): void {
    if (!this.cuentaActiva) return;

    const lineas: typeof this.transferirLineas = [];
    for (const cmd of this.cuentaActiva.comandas || []) {
      if (cmd.estatus === 'cancelada') continue;
      for (const prod of cmd.productos || []) {
        lineas.push({
          idComandaProducto: prod.id,
          idComanda: cmd.id,
          ronda: cmd.numero_ronda,
          seccion: cmd.seccion_nombre || 'Cocina',
          nombre: prod.nombre,
          cantidadOriginal: Number(prod.cantidad) || 0,
          precio: Number(prod.precio) || 0,
          totalOriginal: Number(prod.total) || 0,
          cantidadMover: 0
        });
      }
    }

    if (lineas.length === 0) {
      Swal.fire('Sin productos', 'Esta cuenta no tiene productos activos para transferir.', 'warning');
      return;
    }

    this.transferirLineas = lineas;
    this.transferirModo = 'cuenta_completa';
    this.transferirTipoDestino = this.otrasCuentasAbiertas.length > 0 ? 'cuenta_existente' : 'mesa_libre';
    this.transferirIdCuentaDestino = this.otrasCuentasAbiertas[0]?.id || null;
    const primeraMesaLibre = this.mesas.find((m) => !m.ocupada && m.id !== this.cuentaActiva?.idMesa)
      || this.mesas.find((m) => m.id !== this.cuentaActiva?.idMesa);
    this.transferirIdMesaDestino = primeraMesaLibre ? primeraMesaLibre.id : null;
    this.transferirReferenciaDestino = '';

    this.ocultarModal('detalleCuentaModal');
    setTimeout(() => {
      this.mostrarModal('transferirCuentaModal');
    }, 250);
  }

  toggleLineaTransferir(linea: any): void {
    linea.cantidadMover = linea.cantidadMover > 0 ? 0 : linea.cantidadOriginal;
  }

  ajustarCantidadTransferir(linea: any, delta: number): void {
    let nuevo = this.roundQty((Number(linea.cantidadMover) || 0) + delta);
    if (nuevo < 0) nuevo = 0;
    if (nuevo > linea.cantidadOriginal) nuevo = linea.cantidadOriginal;
    linea.cantidadMover = nuevo;
  }

  seleccionarTodosProductosTransferir(seleccionar: boolean): void {
    for (const l of this.transferirLineas) {
      l.cantidadMover = seleccionar ? l.cantidadOriginal : 0;
    }
  }

  get totalMontoATransferir(): number {
    if (this.transferirModo === 'cuenta_completa') {
      return Number(this.cuentaActiva?.total) || 0;
    }
    let sum = 0;
    for (const l of this.transferirLineas) {
      const q = Number(l.cantidadMover) || 0;
      if (q > 0 && l.cantidadOriginal > 0) {
        sum += (q / l.cantidadOriginal) * l.totalOriginal;
      }
    }
    return Math.round(sum * 100) / 100;
  }

  get countProductosATransferir(): number {
    return this.transferirLineas.filter((l) => (Number(l.cantidadMover) || 0) > 0.0005).length;
  }

  get seTransfiereTodoElConsumo(): boolean {
    if (this.transferirModo === 'cuenta_completa') return true;
    return this.transferirLineas.length > 0 &&
      this.transferirLineas.every((l) => Math.abs((Number(l.cantidadMover) || 0) - l.cantidadOriginal) <= 0.005);
  }

  get transferenciaValida(): boolean {
    if (!this.cuentaActiva) return false;
    if (this.transferirModo === 'productos' && this.countProductosATransferir === 0) return false;
    if (this.transferirTipoDestino === 'cuenta_existente' && !this.transferirIdCuentaDestino) return false;
    if (this.transferirTipoDestino === 'mesa_libre' && !this.transferirIdMesaDestino) return false;
    if (this.transferirTipoDestino === 'nueva_libre' && !(this.transferirReferenciaDestino || '').trim()) return false;
    return true;
  }

  confirmarTransferencia(): void {
    if (!this.cuentaActiva || this.transfiriendoCuenta || !this.transferenciaValida) return;

    const payload: any = {
      modo: this.transferirModo,
      tipo_destino: this.transferirTipoDestino,
      idCuentaDestino: this.transferirTipoDestino === 'cuenta_existente' ? this.transferirIdCuentaDestino : null,
      idMesaDestino: this.transferirTipoDestino === 'mesa_libre' ? this.transferirIdMesaDestino : null,
      referenciaDestino: (this.transferirReferenciaDestino || '').trim() || null
    };

    if (this.transferirModo === 'productos') {
      payload.items = this.transferirLineas
        .filter((l) => (Number(l.cantidadMover) || 0) > 0.0005)
        .map((l) => ({
          idComandaProducto: l.idComandaProducto,
          cantidad: this.roundQty(Number(l.cantidadMover))
        }));
    }

    this.transfiriendoCuenta = true;
    this.comandasService.transferirCuenta(this.cuentaActiva.id, payload).subscribe({
      next: (res: any) => {
        this.transfiriendoCuenta = false;
        if (res && res.success) {
          this.ocultarModal('transferirCuentaModal');
          if (res.data?.origen_cerrada) {
            this.cuentaActiva = null;
          }
          this.cargarTablero(false);
          Swal.fire({
            icon: 'success',
            title: 'Transferencia completada',
            text: res.message || '',
            showConfirmButton: false,
            timer: 1800
          });
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo completar la transferencia.', 'warning');
        }
      },
      error: (err) => {
        this.transfiriendoCuenta = false;
        Swal.fire('Error', err.error?.message || 'Error al transferir pedidos.', 'error');
      }
    });
  }

  private roundQty(n: number): number {
    return Math.round(n * 1000) / 1000;
  }

  getEstatusLabel(estatus: string): string {
    switch (estatus) {
      case 'pendiente': return 'Pendiente';
      case 'en_preparacion': return 'En preparación';
      case 'listo': return 'Lista para entregar';
      case 'entregado': return 'Entregada';
      case 'cancelada': return 'Cancelada';
      default: return estatus;
    }
  }

  getEstatusBadgeClass(estatus: string): string {
    switch (estatus) {
      case 'pendiente': return 'bg-warning text-dark';
      case 'en_preparacion': return 'bg-primary text-white';
      case 'listo': return 'bg-success text-white';
      case 'entregado': return 'bg-secondary-subtle text-secondary';
      case 'cancelada': return 'bg-danger-subtle text-danger';
      default: return 'bg-light text-dark';
    }
  }

  isDisabled(item: any): boolean {
    if (typeof window === 'undefined') return false;
    const bloqueo = localStorage.getItem('bloqueoStock') || 'estricto';
    if (bloqueo === 'desactivado') return false;
    if (bloqueo === 'directo') {
      if (item.inventariar && !item.tiene_componentes) {
        return (item.stock_disponible || 0) < 1;
      }
      return false;
    }
    if (item.inventariar || item.tiene_componentes) {
      return (item.stock_disponible || 0) < 1;
    }
    return false;
  }

  formatCantidad(cantidad: number): string {
    return parseFloat(Number(cantidad).toFixed(2)).toString();
  }

  trackById(_index: number, item: any): number {
    return item.id;
  }

  private mostrarModal(id: string): void {
    const el = document.getElementById(id);
    if (el) {
      const modal = bootstrap.Modal.getOrCreateInstance(el);
      modal.show();
    }
  }

  private ocultarModal(id: string): void {
    const el = document.getElementById(id);
    if (el) {
      const modal = bootstrap.Modal.getInstance(el);
      modal?.hide();
    }
  }
}
