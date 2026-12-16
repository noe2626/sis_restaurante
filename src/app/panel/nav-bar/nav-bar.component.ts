import { Component, OnInit, OnDestroy, Inject, PLATFORM_ID, HostListener, ElementRef } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { isPlatformBrowser } from '@angular/common';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../services/auth.service';
import { SucursalesService } from '../../services/sucursales.service';
import { ConfiguracionSistemaService } from '../../services/configuracion-sistema.service';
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

  private configSub: Subscription | null = null;
  private routerSub: Subscription | null = null;

  constructor(
    private authService: AuthService,
    private router: Router,
    private sucursalesService: SucursalesService,
    private configService: ConfiguracionSistemaService,
    private elementRef: ElementRef,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    this.currentUrl = this.router.url || '';

    this.configSub = this.configService.config$.subscribe((cfg) => {
      this.nombreNegocio = cfg.nombre_negocio || 'POSComandex';
      this.subtituloSistema = cfg.subtitulo_login || 'Sistema Integral para Restaurantes';
      this.logoUrl = cfg.logo_url_resuelta || null;
      this.logoError = false;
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
    const r = this.roleId;
    const items: NavGroupItem[] = [];

    if (r === 1 || r === 2 || r === 3) {
      items.push({
        key: 'inicio',
        label: 'Inicio',
        icon: 'bi-grid-1x2-fill',
        route: '/panel/dashboard',
        matchPrefixes: ['/panel/dashboard']
      });
    }

    if (r === 1 || r === 2 || r === 3) {
      const ventasChildren: SubMenuItem[] = [
        { label: 'Punto de Venta', route: '/ventas', icon: 'bi-shop', iconColor: '#f97316' }
      ];
      if (r === 1 || r === 2) {
        ventasChildren.push({ label: 'Historial de Ventas', route: '/panel/ventas', icon: 'bi-list-stars', iconColor: '#16a34a' });
      }
      ventasChildren.push({ label: 'Clientes', route: '/panel/clientes', icon: 'bi-people-fill', iconColor: '#0284c7' });

      items.push({
        key: 'ventas',
        label: 'Ventas',
        icon: 'bi-cart-fill',
        matchPrefixes: ['/ventas', '/panel/ventas', '/panel/clientes'],
        children: ventasChildren
      });
    }

    if (r === 1 || r === 2 || r === 3) {
      const comandasChildren: SubMenuItem[] = [
        { label: 'Comandero / Mesas', route: '/panel/comandero', icon: 'bi-journal-check', iconColor: '#2563eb' },
        { label: 'Monitor de Preparación', route: '/panel/preparacion', icon: 'bi-fire', iconColor: '#dc2626' },
        { label: 'Reservaciones', route: '/panel/reservaciones', icon: 'bi-calendar2-check', iconColor: '#16a34a' }
      ];
      items.push({
        key: 'comandas',
        label: 'Comandas',
        icon: 'bi-receipt-cutoff',
        matchPrefixes: ['/panel/comandero', '/panel/preparacion', '/panel/reservaciones'],
        children: comandasChildren
      });
    } else if (r === 5) {
      items.push({
        key: 'comandero',
        label: 'Comandero',
        icon: 'bi-journal-check',
        route: '/panel/comandero',
        matchPrefixes: ['/panel/comandero']
      });
    } else if (r === 4) {
      items.push({
        key: 'preparacion',
        label: 'Preparación',
        icon: 'bi-fire',
        route: '/panel/preparacion',
        matchPrefixes: ['/panel/preparacion']
      });
    }

    if (r === 1 || r === 2) {
      items.push({
        key: 'reportes',
        label: 'Reportes',
        icon: 'bi-bar-chart-fill',
        route: '/panel/reportes',
        matchPrefixes: ['/panel/reportes']
      });

      items.push({
        key: 'inventario',
        label: 'Inventario',
        icon: 'bi-box-seam-fill',
        matchPrefixes: ['/panel/productos', '/panel/inventarios', '/panel/mermas', '/panel/fabricaciones'],
        children: [
          { label: 'Productos', route: '/panel/productos', icon: 'bi-box-seam', iconColor: '#2563eb' },
          { label: 'Inventarios', route: '/panel/inventarios', icon: 'bi-journal-text', iconColor: '#0284c7' },
          { label: 'Mermas', route: '/panel/mermas', icon: 'bi-trash3', iconColor: '#dc2626' },
          { label: 'Fabricación', route: '/panel/fabricaciones', icon: 'bi-hammer', iconColor: '#d97706' }
        ]
      });

      items.push({
        key: 'compras',
        label: 'Compras',
        icon: 'bi-bag-fill',
        matchPrefixes: ['/panel/compras', '/panel/proveedores'],
        children: [
          { label: 'Historial de Compras', route: '/panel/compras', icon: 'bi-bag-check', iconColor: '#2563eb' },
          { label: 'Proveedores', route: '/panel/proveedores', icon: 'bi-truck', iconColor: '#d97706' }
        ]
      });

      items.push({
        key: 'admin',
        label: 'Admin',
        icon: 'bi-sliders2',
        matchPrefixes: ['/panel/promociones', '/panel/precios-cliente', '/panel/sesiones-caja', '/panel/mesas', '/panel/secciones-preparacion'],
        children: [
          { label: 'Promociones', route: '/panel/promociones', icon: 'bi-tags-fill', iconColor: '#dc2626' },
          { label: 'Precios Especiales', route: '/panel/precios-cliente', icon: 'bi-person-badge', iconColor: '#d97706' },
          { label: 'Sesiones de Caja', route: '/panel/sesiones-caja', icon: 'bi-clock-history', iconColor: '#2563eb' },
          { label: 'Mesas', route: '/panel/mesas', icon: 'bi-grid-3x3-gap', iconColor: '#16a34a' },
          { label: 'Secciones de Preparación', route: '/panel/secciones-preparacion', icon: 'bi-grid-1x2', iconColor: '#ea580c' }
        ]
      });
    }

    this.mainNavItems = items;

    if (r === 1) {
      this.configNavItem = {
        key: 'config',
        label: 'Config.',
        icon: 'bi-gear-fill',
        matchPrefixes: ['/panel/usuarios', '/panel/sucursales', '/panel/cajas', '/panel/canales-venta', '/panel/configuracion'],
        children: [
          { label: 'Usuarios', route: '/panel/usuarios', icon: 'bi-person-gear', iconColor: '#475569' },
          { label: 'Sucursales', route: '/panel/sucursales', icon: 'bi-shop', iconColor: '#2563eb' },
          { label: 'Cajas', route: '/panel/cajas', icon: 'bi-cash-stack', iconColor: '#16a34a' },
          { label: 'Canales de Venta', route: '/panel/canales-venta', icon: 'bi-sliders', iconColor: '#d97706' },
          { label: 'Configuración del Sistema', route: '/panel/configuracion', icon: 'bi-gear-wide-connected', iconColor: '#0b1e3d' }
        ]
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
      this.router.navigate([item.route]);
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
    if (this.roleId === 4) return '/panel/preparacion';
    if (this.roleId === 5) return '/panel/comandero';
    return '/panel/dashboard';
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
          localStorage.setItem('manejaIva', (suc.manejaIva ?? 0).toString());
          localStorage.setItem('imprimeTicket', (suc.imprimeTicket ?? 1).toString());
          localStorage.setItem('bloqueoStock', suc.bloqueoStock || 'estricto');
          localStorage.removeItem('idCaja');
          localStorage.removeItem('caja');
          const destino = this.roleId === 4
            ? '/panel/preparacion'
            : (this.roleId === 5 ? '/panel/comandero' : (this.roleId === 3 ? '/ventas' : '/panel/dashboard'));
          this.router.navigate([destino]).then(() => {
            window.location.reload();
          });
        }
      });
    }
  }

  logout(): void {
    this.cerrarMenu();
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
      localStorage.removeItem('idSucursal');
      localStorage.removeItem('sucursal');
      localStorage.removeItem('manejaIva');
      localStorage.removeItem('imprimeTicket');
      localStorage.removeItem('idCaja');
      localStorage.removeItem('caja');
    }
    this.router.navigate(['/login']);
  }
}
