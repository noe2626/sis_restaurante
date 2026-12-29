import { Component, OnInit, OnDestroy, Inject, PLATFORM_ID, HostListener, ElementRef } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { isPlatformBrowser } from '@angular/common';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../services/auth.service';
import { SucursalesService } from '../../services/sucursales.service';
import { ConfiguracionSistemaService } from '../../services/configuracion-sistema.service';
import { PermisosService } from '../../services/permisos.service';
import { ManualAyudaService } from '../../services/manual-ayuda.service';
import { AsistenciaService, TerminalKioscoInfo } from '../../services/asistencia.service';
import { BloqueoPantallaService } from '../../services/bloqueo-pantalla.service';
import Swal from 'sweetalert2';
import CryptoJS from 'crypto-js';
import { environment } from '../../../environments/environment';

export interface SubMenuItem {
  label: string;
  route: string;
  icon: string;
  iconColor?: string;
}

export interface NavGroupItem {
  key: string;
  label: string;
  icon: string;
  route?: string;
  matchPrefixes: string[];
  children?: SubMenuItem[];
}

@Component({
  selector: 'app-nav-bar',
  templateUrl: './nav-bar.component.html',
  styleUrl: './nav-bar.component.css'
})
export class NavBarComponent implements OnInit, OnDestroy {
  sucursalNombre: string = '';
  userSucursales: any[] = [];
  roleId: number = 0;
  userName: string = '';
  nombreNegocio: string = 'POSComandex';
  subtituloSistema: string = 'Sistema Integral para Restaurantes';
  logoUrl: string | null = null;
  logoError: boolean = false;
  menuAbierto: boolean = false;
  openSubmenuKey: string | null = null;
  submenuTop: number = 80;
  currentUrl: string = '';
  mainNavItems: NavGroupItem[] = [];
  configNavItem: NavGroupItem | null = null;
  facturacionHabilitada: boolean = false;
  terminalChecador: TerminalKioscoInfo | null = null;

  private configSub: Subscription | null = null;
  private routerSub: Subscription | null = null;
  private terminalSub: Subscription | null = null;

  constructor(
    private authService: AuthService,
    private router: Router,
    private sucursalesService: SucursalesService,
    private configService: ConfiguracionSistemaService,
    private permisosService: PermisosService,
    private manualAyudaService: ManualAyudaService,
    private asistenciaService: AsistenciaService,
    private bloqueoService: BloqueoPantallaService,
    private elementRef: ElementRef,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  abrirAyuda(): void {
    this.cerrarMenu();
    this.manualAyudaService.abrirManualContextual();
  }

  abrirChecadorKiosco(): void {
    this.cerrarMenu();
    this.asistenciaService.abrirVentanaKiosco();
  }

  get puedeBloquearPantalla(): boolean {
    return this.roleId === 1 || this.roleId === 2;
  }

  bloquearPantalla(): void {
    this.cerrarMenu();
    this.bloqueoService.bloquear();
  }

  get canAccessConfig(): boolean {
    return this.permisosService.canAccess('configuracion', [1]);
  }

  ngOnInit(): void {
    this.currentUrl = this.router.url || '';

    this.configSub = this.configService.config$.subscribe((cfg) => {
      this.nombreNegocio = cfg.nombre_negocio || 'POSComandex';
      this.subtituloSistema = cfg.subtitulo_login || 'Sistema Integral para Restaurantes';
      this.logoUrl = cfg.logo_url_resuelta || null;
      this.logoError = false;
      const nuevoEstadoFact = !!cfg.facturacion_habilitada;
      if (nuevoEstadoFact !== this.facturacionHabilitada) {
        this.facturacionHabilitada = nuevoEstadoFact;
        if (this.roleId) {
          this.buildNavItems();
        }
      }
    });

    this.terminalSub = this.asistenciaService.terminalAutorizada$.subscribe((term) => {
      this.terminalChecador = term;
    });

    this.routerSub = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe((ev: any) => {
        this.currentUrl = ev.urlAfterRedirects || ev.url || '';
        this.menuAbierto = false;
        this.openSubmenuKey = null;
      });

    if (isPlatformBrowser(this.platformId)) {
      this.sucursalNombre = localStorage.getItem('sucursal') || '';
      this.userName = localStorage.getItem('userName') || '';

      const encryptedIdTipo = localStorage.getItem('idTipo') || '';
      if (encryptedIdTipo) {
        try {
          this.roleId = parseInt(CryptoJS.AES.decrypt(encryptedIdTipo, environment.secretKey).toString(CryptoJS.enc.Utf8), 10);
        } catch (e) {
          console.error('Error decrypting role in navbar:', e);
        }
      }

      this.buildNavItems();
      this.cargarSucursales();
    }
  }

  ngOnDestroy(): void {
    if (this.configSub) this.configSub.unsubscribe();
    if (this.routerSub) this.routerSub.unsubscribe();
    if (this.terminalSub) this.terminalSub.unsubscribe();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.openSubmenuKey) return;
    const target = event.target as HTMLElement | null;
    if (target && !target.closest('.pcx-sidebar') && !target.closest('.pcx-submenu-popover')) {
      this.openSubmenuKey = null;
    }
  }

  get roleLabel(): string {
    switch (this.roleId) {
      case 1: return 'Administrador';
      case 2: return 'Supervisor';
      case 3: return 'Cajero';
      case 4: return 'Preparación';
      case 5: return 'Mesero';
      case 6: return 'Personalizado';
      case 7: return 'Contador';
      default: return 'Usuario';
    }
  }

  get esMarcaPosComandex(): boolean {
    return this.nombreNegocio.trim().toLowerCase() === 'poscomandex';
  }

  get activeSubmenuGroup(): NavGroupItem | null {
    if (!this.openSubmenuKey) return null;
    if (this.configNavItem && this.configNavItem.key === this.openSubmenuKey) {
      return this.configNavItem;
    }
    return this.mainNavItems.find((g) => g.key === this.openSubmenuKey) || null;
  }

  private buildNavItems(): void {
    const can = (key: string, roles: number[]) => this.permisosService.canAccess(key, roles);
    const items: NavGroupItem[] = [];

    if (can('dashboard', [1, 2]) || can('dashboard-cajero', [3])) {
      items.push({
        key: 'inicio',
        label: 'Inicio',
        icon: 'bi-grid-1x2-fill',
        route: '/panel/dashboard',
        matchPrefixes: ['/panel/dashboard']
      });
    }

    const ventasChildren: SubMenuItem[] = [];
    if (can('pos', [1, 2, 3])) {
      ventasChildren.push({ label: 'Punto de Venta', route: '/ventas', icon: 'bi-shop', iconColor: '#f97316' });
    }
    if (can('ventas', [1, 2, 7])) {
      ventasChildren.push({ label: 'Historial de Ventas', route: '/panel/ventas', icon: 'bi-list-stars', iconColor: '#16a34a' });
    }
    if (can('clientes', [1, 2, 3, 7])) {
      ventasChildren.push({ label: 'Clientes', route: '/panel/clientes', icon: 'bi-people-fill', iconColor: '#0284c7' });
    }
    if (ventasChildren.length > 0) {
      items.push({
        key: 'ventas',
        label: 'Ventas',
        icon: 'bi-cart-fill',
        matchPrefixes: ventasChildren.map((c) => c.route),
        children: ventasChildren
      });
    }

    // Facturación CFDI 4.0 — SOLO visible cuando Facturama está configurado y activo
    if (this.facturacionHabilitada && can('facturacion', [1, 7])) {
      items.push({
        key: 'facturacion',
        label: 'Facturación',
        icon: 'bi-file-earmark-text-fill',
        route: '/panel/facturacion',
        matchPrefixes: ['/panel/facturacion']
      });
    }

    const comandasChildren: SubMenuItem[] = [];
    if (can('comandero', [1, 2, 3, 5])) {
      comandasChildren.push({ label: 'Comandero / Mesas', route: '/panel/comandero', icon: 'bi-journal-check', iconColor: '#2563eb' });
    }
    if (can('preparacion', [1, 2, 3, 4])) {
      comandasChildren.push({ label: 'Monitor de Preparación', route: '/panel/preparacion', icon: 'bi-fire', iconColor: '#dc2626' });
    }
    if (can('reservaciones', [1, 2, 3])) {
      comandasChildren.push({ label: 'Reservaciones', route: '/panel/reservaciones', icon: 'bi-calendar2-check', iconColor: '#16a34a' });
    }
    if (comandasChildren.length === 1 && !can('reservaciones', [1, 2, 3])) {
      const unico = comandasChildren[0];
      items.push({
        key: unico.route === '/panel/comandero' ? 'comandero' : 'preparacion',
        label: unico.route === '/panel/comandero' ? 'Comandero' : 'Preparación',
        icon: unico.icon,
        route: unico.route,
        matchPrefixes: [unico.route]
      });
    } else if (comandasChildren.length > 0) {
      items.push({
        key: 'comandas',
        label: 'Comandas',
        icon: 'bi-receipt-cutoff',
        matchPrefixes: comandasChildren.map((c) => c.route),
        children: comandasChildren
      });
    }

    if (can('reportes', [1, 2, 7])) {
      items.push({
        key: 'reportes',
        label: 'Reportes',
        icon: 'bi-bar-chart-fill',
        route: '/panel/reportes',
        matchPrefixes: ['/panel/reportes']
      });
    }

    const invChildren: SubMenuItem[] = [];
    if (can('productos', [1, 2])) {
      invChildren.push({ label: 'Productos', route: '/panel/productos', icon: 'bi-box-seam', iconColor: '#2563eb' });
      invChildren.push({ label: 'Categorías', route: '/panel/categorias', icon: 'bi-tags-fill', iconColor: '#ea580c' });
      invChildren.push({ label: 'Creador de Menú', route: '/panel/menu', icon: 'bi-journal-richtext', iconColor: '#16a34a' });
    }
    if (can('inventarios', [1, 2])) {
      invChildren.push({ label: 'Inventarios', route: '/panel/inventarios', icon: 'bi-journal-text', iconColor: '#0284c7' });
    }
    if (can('mermas', [1, 2])) {
      invChildren.push({ label: 'Mermas', route: '/panel/mermas', icon: 'bi-trash3', iconColor: '#dc2626' });
    }
    if (can('fabricaciones', [1, 2])) {
      invChildren.push({ label: 'Fabricación', route: '/panel/fabricaciones', icon: 'bi-hammer', iconColor: '#d97706' });
    }
    if (invChildren.length > 0) {
      items.push({
        key: 'inventario',
        label: 'Inventario',
        icon: 'bi-box-seam-fill',
        matchPrefixes: invChildren.map((c) => c.route),
        children: invChildren
      });
    }

    const comprasChildren: SubMenuItem[] = [];
    if (can('compras', [1, 2, 7])) {
      comprasChildren.push({ label: 'Historial de Compras', route: '/panel/compras', icon: 'bi-bag-check', iconColor: '#2563eb' });
    }
    if (can('gastos', [1, 2, 7])) {
      comprasChildren.push({ label: 'Gastos Operativos', route: '/panel/gastos', icon: 'bi-cash-coin', iconColor: '#dc2626' });
    }
    if (can('proveedores', [1, 2, 7])) {
      comprasChildren.push({ label: 'Proveedores', route: '/panel/proveedores', icon: 'bi-truck', iconColor: '#d97706' });
    }
    if (comprasChildren.length > 0) {
      items.push({
        key: 'compras',
        label: 'Compras',
        icon: 'bi-bag-fill',
        matchPrefixes: comprasChildren.map((c) => c.route),
        children: comprasChildren
      });
    }

    const adminChildren: SubMenuItem[] = [];
    if (can('promociones', [1, 2])) {
      adminChildren.push({ label: 'Promociones', route: '/panel/promociones', icon: 'bi-tags-fill', iconColor: '#dc2626' });
    }
    if (can('precios-cliente', [1, 2])) {
      adminChildren.push({ label: 'Precios Especiales', route: '/panel/precios-cliente', icon: 'bi-person-badge', iconColor: '#d97706' });
    }
    if (can('sesiones-caja', [1, 2])) {
      adminChildren.push({ label: 'Sesiones de Caja', route: '/panel/sesiones-caja', icon: 'bi-clock-history', iconColor: '#2563eb' });
    }
    if (can('mesas', [1, 2])) {
      adminChildren.push({ label: 'Mesas', route: '/panel/mesas', icon: 'bi-grid-3x3-gap', iconColor: '#16a34a' });
    }
    if (can('secciones-preparacion', [1, 2])) {
      adminChildren.push({ label: 'Secciones de Preparación', route: '/panel/secciones-preparacion', icon: 'bi-grid-1x2', iconColor: '#ea580c' });
    }
    if (can('asistencia', [1, 2, 7])) {
      adminChildren.push({ label: 'Control de Asistencia', route: '/panel/asistencia', icon: 'bi-clock-fill', iconColor: '#0284c7' });
    }
    if (adminChildren.length > 0) {
      items.push({
        key: 'admin',
        label: 'Admin',
        icon: 'bi-sliders2',
        matchPrefixes: adminChildren.map((c) => c.route),
        children: adminChildren
      });
    }

    this.mainNavItems = items;

    const configChildren: SubMenuItem[] = [];
    if (can('usuarios', [1])) {
      configChildren.push({ label: 'Usuarios', route: '/panel/usuarios', icon: 'bi-person-gear', iconColor: '#475569' });
    }
    if (can('sucursales', [1])) {
      configChildren.push({ label: 'Sucursales', route: '/panel/sucursales', icon: 'bi-shop', iconColor: '#2563eb' });
    }
    if (can('cajas', [1])) {
      configChildren.push({ label: 'Cajas', route: '/panel/cajas', icon: 'bi-cash-stack', iconColor: '#16a34a' });
    }
    if (can('canales-venta', [1])) {
      configChildren.push({ label: 'Canales de Venta', route: '/panel/canales-venta', icon: 'bi-sliders', iconColor: '#d97706' });
    }
    if (can('configuracion', [1])) {
      configChildren.push({ label: 'Configuración del Sistema', route: '/panel/configuracion', icon: 'bi-gear-wide-connected', iconColor: '#0b1e3d' });
    }

    if (configChildren.length > 0) {
      this.configNavItem = {
        key: 'config',
        label: 'Config.',
        icon: 'bi-gear-fill',
        matchPrefixes: configChildren.map((c) => c.route),
        children: configChildren
      };
    } else {
      this.configNavItem = null;
    }
  }

  isGroupActive(item: NavGroupItem): boolean {
    const url = (this.currentUrl || '').split('?')[0];
    return item.matchPrefixes.some((p) => url === p || url.startsWith(p + '/'));
  }

  isSubRouteActive(route: string): boolean {
    const url = (this.currentUrl || '').split('?')[0];
    return url === route || url.startsWith(route + '/');
  }

  onNavGroupClick(item: NavGroupItem, event: MouseEvent): void {
    event.stopPropagation();
    if (item.route && !item.children?.length) {
      this.openSubmenuKey = null;
      this.menuAbierto = false;
      if (item.route === '/ventas') {
        this.asistenciaService.abrirPuntoDeVenta();
      } else {
        this.router.navigate([item.route]);
      }
      return;
    }

    if (this.openSubmenuKey === item.key) {
      this.openSubmenuKey = null;
      return;
    }

    const btnEl = event.currentTarget as HTMLElement | null;
    if (btnEl && isPlatformBrowser(this.platformId)) {
      const rect = btnEl.getBoundingClientRect();
      const estimatedHeight = 46 + ((item.children?.length || 0) * 42) + 12;
      const maxTop = Math.max(68, window.innerHeight - estimatedHeight - 10);
      this.submenuTop = Math.min(Math.max(68, rect.top), maxTop);
    }
    this.openSubmenuKey = item.key;
  }

  navigateSubItem(route: string): void {
    this.openSubmenuKey = null;
    this.menuAbierto = false;
    if (route === '/ventas') {
      this.asistenciaService.abrirPuntoDeVenta();
      return;
    }
    this.router.navigate([route]);
  }

  toggleMenu(): void {
    this.menuAbierto = !this.menuAbierto;
    if (!this.menuAbierto) {
      this.openSubmenuKey = null;
    }
  }

  cerrarMenu(): void {
    this.menuAbierto = false;
    this.openSubmenuKey = null;
  }

  getHomeRoute(): string {
    return this.permisosService.getDefaultRoute(this.facturacionHabilitada);
  }

  cargarSucursales(): void {
    this.sucursalesService.getSucursalesByUsuario().subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.userSucursales = res.data || [];
        }
      },
      error: (err) => {
        console.error('Error al cargar sucursales asignadas:', err);
      }
    });
  }

  cambiarSucursal(suc: any): void {
    if (isPlatformBrowser(this.platformId)) {
      const currentBranchId = localStorage.getItem('idSucursal');
      if (currentBranchId && currentBranchId === suc.idSucursal.toString()) {
        return;
      }

      Swal.fire({
        title: '¿Cambiar de sucursal?',
        text: `¿Estás seguro de que deseas cambiar a la sucursal "${suc.sucursal}"? Tu caja actual de esta sucursal permanecerá abierta para que puedas retomarla cuando regreses.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#0b1e3d',
        cancelButtonColor: '#dc2626',
        confirmButtonText: 'Sí, cambiar',
        cancelButtonText: 'Cancelar'
      }).then((result) => {
        if (result.isConfirmed) {
          localStorage.setItem('idSucursal', suc.idSucursal.toString());
          localStorage.setItem('sucursal', suc.sucursal);
          localStorage.setItem('direccionSucursal', suc.direccion || '');
          localStorage.setItem('telefonoSucursal', suc.telefono || '');
          localStorage.setItem('manejaIva', (suc.manejaIva ?? 0).toString());
          localStorage.setItem('calculaIvaPos', (suc.calculaIvaPos ?? 0).toString());
          localStorage.setItem('imprimeTicket', (suc.imprimeTicket ?? 1).toString());
          localStorage.setItem('bloqueoStock', suc.bloqueoStock || 'estricto');
          localStorage.removeItem('idCaja');
          localStorage.removeItem('caja');
          localStorage.removeItem('anchoTicketCaja');
          const destino = this.permisosService.getDefaultRoute(this.facturacionHabilitada);
          this.router.navigate([destino]).then(() => {
            window.location.reload();
          });
        }
      });
    }
  }

  logout(): void {
    this.cerrarMenu();
    this.bloqueoService.limpiarBloqueo();
    this.authService.logout().subscribe({
      next: () => {
        this.clearSessionAndRedirect();
      },
      error: (err) => {
        console.error('Error al cerrar sesión en servidor:', err);
        this.clearSessionAndRedirect();
      }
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
}
