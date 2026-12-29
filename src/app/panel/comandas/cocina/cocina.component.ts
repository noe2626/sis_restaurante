import { Component, Inject, OnDestroy, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { interval, Observable, Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import CryptoJS from 'crypto-js';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../services/auth.service';
import { ComandasService } from '../../../services/comandas.service';
import { ConfiguracionSistemaService } from '../../../services/configuracion-sistema.service';
import { PermisosService } from '../../../services/permisos.service';
import { ManualAyudaService } from '../../../services/manual-ayuda.service';
import { AsistenciaService, TerminalKioscoInfo } from '../../../services/asistencia.service';
import { BloqueoPantallaService } from '../../../services/bloqueo-pantalla.service';
import { NotificacionesPantallaService, NuevaNotificacionPantalla } from '../../../services/notificaciones-pantalla.service';

@Component({
  selector: 'app-cocina',
  templateUrl: './cocina.component.html',
  styleUrl: './cocina.component.css'
})
export class CocinaComponent implements OnInit, OnDestroy {
  idSucursal: number = 0;
  sucursalNombre: string = '';
  roleId: number = 0;
  userName: string = '';

  pendientes: any[] = [];
  enPreparacion: any[] = [];
  listas: any[] = [];

  seccionesDisponibles: Array<{ id: number; nombre: string; idSucursal: number | null }> = [];
  seccionBloqueada: { id: number; nombre: string } | null = null;
  idSeccionSeleccionada: number = 0; // 0 = Todas (solo para roles sin sección bloqueada)

  vistaActiva: 'cocina' | 'listas' = 'cocina';
  cargando: boolean = false;
  syncSegundos: number = 10;
  ultimaActualizacion: Date | null = null;
  procesandoIds = new Set<number>();

  private pollSub: Subscription | null = null;
  private enVuelo: boolean = false;
  private inicializadoMonitor: boolean = false;
  private comandasConocidasIds = new Set<number>();
  private onVisibilityChangeHandler = () => {
    if (typeof document !== 'undefined' && !document.hidden && this.idSucursal) {
      this.cargarComandas(false);
    }
  };

  terminalChecador$: Observable<TerminalKioscoInfo | null>;
  sonidoActivo$: Observable<boolean>;

  constructor(
    private comandasService: ComandasService,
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
    this.manualAyudaService.abrirManualContextual('preparacion');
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
    return this.permisosService.getHomeRouteFromFullscreen('preparacion');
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
        this.syncSegundos = 10;
        this.cargarComandas(true);
        // Auto-actualización silenciosa cada 10 segundos en Preparación
        this.pollSub = interval(this.syncSegundos * 1000).subscribe(() => {
          this.cargarComandas(false);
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

  onSeccionChange(): void {
    this.inicializadoMonitor = false;
    this.comandasConocidasIds.clear();
    this.cargarComandas(true, true);
  }

  cargarComandas(mostrarSpinner: boolean = false, forzar: boolean = false): void {
    if (!this.idSucursal || (this.enVuelo && !forzar)) return;
    this.enVuelo = true;
    if (mostrarSpinner) {
      this.cargando = true;
    }

    const filtroSeccion = !this.seccionBloqueada && this.idSeccionSeleccionada > 0
      ? this.idSeccionSeleccionada
      : null;

    this.comandasService.monitorCocina(this.idSucursal, filtroSeccion).subscribe({
      next: (res: any) => {
        this.enVuelo = false;
        this.cargando = false;
        if (res && res.success && res.data) {
          const nuevosPendientes = res.data.pendientes || [];
          const nuevosEnPrep = res.data.en_preparacion || [];
          const nuevasListas = res.data.listas || [];

          this.procesarNotificacionesNuevas(nuevosPendientes, nuevosEnPrep, nuevasListas);

          this.pendientes = nuevosPendientes;
          this.enPreparacion = nuevosEnPrep;
          this.listas = nuevasListas;
          this.seccionesDisponibles = res.data.secciones_disponibles || [];
          this.seccionBloqueada = res.data.seccion_bloqueada || null;
          this.ultimaActualizacion = new Date();
        }
      },
      error: (err) => {
        this.enVuelo = false;
        this.cargando = false;
        console.error('Error al consultar monitor de preparación:', err);
      }
    });
  }

  private procesarNotificacionesNuevas(pendientes: any[], enPrep: any[], listas: any[]): void {
    if (!this.inicializadoMonitor) {
      pendientes.forEach((c) => this.comandasConocidasIds.add(Number(c.id)));
      enPrep.forEach((c) => this.comandasConocidasIds.add(Number(c.id)));
      listas.forEach((c) => this.comandasConocidasIds.add(Number(c.id)));
      this.inicializadoMonitor = true;
      return;
    }

    const nuevasComandas = pendientes.filter((c) => !this.comandasConocidasIds.has(Number(c.id)));

    pendientes.forEach((c) => this.comandasConocidasIds.add(Number(c.id)));
    enPrep.forEach((c) => this.comandasConocidasIds.add(Number(c.id)));
    listas.forEach((c) => this.comandasConocidasIds.add(Number(c.id)));

    if (nuevasComandas.length > 0) {
      const avisos: NuevaNotificacionPantalla[] = nuevasComandas.map((c) => {
        const ronda = Number(c.numero_ronda) || 1;
        const cantProductos = Array.isArray(c.productos) ? c.productos.length : 0;
        return {
          tipo: 'nueva_comanda',
          titulo: ronda > 1 ? `Nueva ronda en preparación` : `Nueva comanda en preparación`,
          subtitulo: `${c.referencia || 'Comanda'}${c.seccion_nombre ? ' · ' + c.seccion_nombre : ''}`,
          detalle: `${cantProductos} platillo${cantProductos === 1 ? '' : 's'} · Folio ${c.folio || ''}`,
          badge: `Ronda #${ronda}`,
          accionLabel: 'Ver pendientes',
          onClick: () => {
            this.vistaActiva = 'cocina';
          }
        };
      });
      this.notificacionesService.notificarLote(avisos);
    }
  }

  cambiarEstatus(comanda: any, nuevoEstatus: 'pendiente' | 'en_preparacion' | 'listo' | 'entregado'): void {
    if (this.procesandoIds.has(comanda.id)) return;
    this.procesandoIds.add(comanda.id);

    this.comandasService.actualizarEstatus(comanda.id, nuevoEstatus).subscribe({
      next: (res: any) => {
        this.procesandoIds.delete(comanda.id);
        if (res && res.success) {
          this.cargarComandas(false);
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo actualizar el estatus.', 'warning');
        }
      },
      error: (err) => {
        this.procesandoIds.delete(comanda.id);
        console.error('Error al actualizar estatus:', err);
        Swal.fire('Error', err.error?.message || 'Error al actualizar el estatus de la comanda.', 'error');
      }
    });
  }

  getBadgeTiempoClass(minutos: number): string {
    if (minutos >= 20) return 'bg-danger text-white';
    if (minutos >= 10) return 'bg-warning text-dark';
    return 'bg-success-subtle text-success border border-success-subtle';
  }

  formatCantidad(cantidad: number): string {
    return parseFloat(Number(cantidad).toFixed(2)).toString();
  }

  trackByComandaId(_index: number, item: any): number {
    return item.id;
  }

  trackByProdId(_index: number, item: any): number {
    return item.id;
  }
}
