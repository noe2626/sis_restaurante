import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import CryptoJS from 'crypto-js';
import { environment } from '../../environments/environment';

export interface PermisoItem {
  key: string;
  label: string;
  route: string;
  icon: string;
  iconColor: string;
  defaultRoles: number[];
}

export interface PermisoGrupo {
  groupKey: string;
  groupLabel: string;
  groupIcon: string;
  items: PermisoItem[];
}

export const PERMISOS_CATALOGO: PermisoGrupo[] = [
  {
    groupKey: 'inicio',
    groupLabel: 'Inicio',
    groupIcon: 'bi-grid-1x2-fill',
    items: [
      { key: 'dashboard', label: 'Dashboard Admin / General', route: '/panel/dashboard', icon: 'bi-grid-1x2-fill', iconColor: '#0b1e3d', defaultRoles: [1, 2] },
      { key: 'dashboard-cajero', label: 'Dashboard de Cajero (Turno)', route: '/panel/dashboard', icon: 'bi-cash-stack', iconColor: '#16a34a', defaultRoles: [3] }
    ]
  },
  {
    groupKey: 'ventas',
    groupLabel: 'Ventas',
    groupIcon: 'bi-cart-fill',
    items: [
      { key: 'pos', label: 'Punto de Venta (Caja)', route: '/ventas', icon: 'bi-shop', iconColor: '#f97316', defaultRoles: [1, 2, 3] },
      { key: 'ventas', label: 'Historial de Ventas', route: '/panel/ventas', icon: 'bi-list-stars', iconColor: '#16a34a', defaultRoles: [1, 2, 7] },
      { key: 'facturacion', label: 'Facturación CFDI 4.0', route: '/panel/facturacion', icon: 'bi-file-earmark-text-fill', iconColor: '#0b1e3d', defaultRoles: [1, 7] },
      { key: 'clientes', label: 'Clientes', route: '/panel/clientes', icon: 'bi-people-fill', iconColor: '#0284c7', defaultRoles: [1, 2, 3, 7] }
    ]
  },
  {
    groupKey: 'comandas',
    groupLabel: 'Comandas y Servicio',
    groupIcon: 'bi-receipt-cutoff',
    items: [
      { key: 'comandero', label: 'Comandero / Mesas', route: '/panel/comandero', icon: 'bi-journal-check', iconColor: '#2563eb', defaultRoles: [1, 2, 3, 5] },
      { key: 'preparacion', label: 'Monitor de Preparación', route: '/panel/preparacion', icon: 'bi-fire', iconColor: '#dc2626', defaultRoles: [1, 2, 3, 4] },
      { key: 'reservaciones', label: 'Reservaciones', route: '/panel/reservaciones', icon: 'bi-calendar2-check', iconColor: '#16a34a', defaultRoles: [1, 2, 3] }
    ]
  },
  {
    groupKey: 'reportes',
    groupLabel: 'Reportes',
    groupIcon: 'bi-bar-chart-fill',
    items: [
      { key: 'reportes', label: 'Reportes y Estadísticas', route: '/panel/reportes', icon: 'bi-bar-chart-fill', iconColor: '#7c3aed', defaultRoles: [1, 2, 7] }
    ]
  },
  {
    groupKey: 'inventario',
    groupLabel: 'Inventario',
    groupIcon: 'bi-box-seam-fill',
    items: [
      { key: 'productos', label: 'Productos', route: '/panel/productos', icon: 'bi-box-seam', iconColor: '#2563eb', defaultRoles: [1, 2] },
      { key: 'inventarios', label: 'Inventarios', route: '/panel/inventarios', icon: 'bi-journal-text', iconColor: '#0284c7', defaultRoles: [1, 2] },
      { key: 'mermas', label: 'Mermas', route: '/panel/mermas', icon: 'bi-trash3', iconColor: '#dc2626', defaultRoles: [1, 2] },
      { key: 'fabricaciones', label: 'Fabricación', route: '/panel/fabricaciones', icon: 'bi-hammer', iconColor: '#d97706', defaultRoles: [1, 2] }
    ]
  },
  {
    groupKey: 'compras',
    groupLabel: 'Compras y Egresos',
    groupIcon: 'bi-bag-fill',
    items: [
      { key: 'compras', label: 'Historial de Compras', route: '/panel/compras', icon: 'bi-bag-check', iconColor: '#2563eb', defaultRoles: [1, 2, 7] },
      { key: 'gastos', label: 'Gastos Operativos', route: '/panel/gastos', icon: 'bi-cash-coin', iconColor: '#dc2626', defaultRoles: [1, 2, 7] },
      { key: 'proveedores', label: 'Proveedores', route: '/panel/proveedores', icon: 'bi-truck', iconColor: '#d97706', defaultRoles: [1, 2, 7] }
    ]
  },
  {
    groupKey: 'admin',
    groupLabel: 'Administración',
    groupIcon: 'bi-sliders2',
    items: [
      { key: 'promociones', label: 'Promociones', route: '/panel/promociones', icon: 'bi-tags-fill', iconColor: '#dc2626', defaultRoles: [1, 2] },
      { key: 'precios-cliente', label: 'Precios Especiales', route: '/panel/precios-cliente', icon: 'bi-person-badge', iconColor: '#d97706', defaultRoles: [1, 2] },
      { key: 'sesiones-caja', label: 'Sesiones de Caja', route: '/panel/sesiones-caja', icon: 'bi-clock-history', iconColor: '#2563eb', defaultRoles: [1, 2] },
      { key: 'mesas', label: 'Mesas', route: '/panel/mesas', icon: 'bi-grid-3x3-gap', iconColor: '#16a34a', defaultRoles: [1, 2] },
      { key: 'secciones-preparacion', label: 'Secciones de Preparación', route: '/panel/secciones-preparacion', icon: 'bi-grid-1x2', iconColor: '#ea580c', defaultRoles: [1, 2] },
      { key: 'asistencia', label: 'Control de Asistencia', route: '/panel/asistencia', icon: 'bi-clock-fill', iconColor: '#0284c7', defaultRoles: [1, 2, 7] }
    ]
  },
  {
    groupKey: 'config',
    groupLabel: 'Configuración',
    groupIcon: 'bi-gear-fill',
    items: [
      { key: 'usuarios', label: 'Usuarios', route: '/panel/usuarios', icon: 'bi-person-gear', iconColor: '#475569', defaultRoles: [1] },
      { key: 'sucursales', label: 'Sucursales', route: '/panel/sucursales', icon: 'bi-shop', iconColor: '#2563eb', defaultRoles: [1] },
      { key: 'cajas', label: 'Cajas', route: '/panel/cajas', icon: 'bi-cash-stack', iconColor: '#16a34a', defaultRoles: [1] },
      { key: 'canales-venta', label: 'Canales de Venta', route: '/panel/canales-venta', icon: 'bi-sliders', iconColor: '#d97706', defaultRoles: [1] },
      { key: 'configuracion', label: 'Configuración del Sistema', route: '/panel/configuracion', icon: 'bi-gear-wide-connected', iconColor: '#0b1e3d', defaultRoles: [1] }
    ]
  }
];

export const PERMISOS_FLAT: PermisoItem[] = PERMISOS_CATALOGO.reduce<PermisoItem[]>(
  (acc, g) => acc.concat(g.items),
  []
);

const FULLSCREEN_KEYS = new Set(['pos', 'comandero', 'preparacion']);

@Injectable({
  providedIn: 'root'
})
export class PermisosService {
  constructor(@Inject(PLATFORM_ID) private platformId: Object) {}

  getRoleId(): number {
    if (!isPlatformBrowser(this.platformId)) return 0;
    const encryptedIdTipo = localStorage.getItem('idTipo') || '';
    if (!encryptedIdTipo) return 0;
    try {
      const val = CryptoJS.AES.decrypt(encryptedIdTipo, environment.secretKey).toString(CryptoJS.enc.Utf8);
      return parseInt(val, 10) || 0;
    } catch {
      return 0;
    }
  }

  getPermisos(): string[] {
    if (!isPlatformBrowser(this.platformId)) return [];
    const encrypted = localStorage.getItem('userPermisos') || '';
    if (!encrypted) return [];
    try {
      const raw = CryptoJS.AES.decrypt(encrypted, environment.secretKey).toString(CryptoJS.enc.Utf8);
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  savePermisos(permisos: string[] | null | undefined): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const list = Array.isArray(permisos) ? permisos : [];
    const encrypted = CryptoJS.AES.encrypt(JSON.stringify(list), environment.secretKey).toString();
    localStorage.setItem('userPermisos', encrypted);
  }

  clearPermisos(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    localStorage.removeItem('userPermisos');
  }

  canAccess(permisoKey: string, allowedRoles?: number[]): boolean {
    const roleId = this.getRoleId();
    if (!roleId) return false;

    if (roleId === 6) {
      return this.getPermisos().includes(permisoKey);
    }

    if (allowedRoles && allowedRoles.length > 0) {
      return allowedRoles.includes(roleId);
    }

    const item = PERMISOS_FLAT.find((p) => p.key === permisoKey);
    return item ? item.defaultRoles.includes(roleId) : false;
  }

  getDefaultRoute(facturacionHabilitada = false): string {
    const roleId = this.getRoleId();
    if (roleId === 3) return '/ventas';
    if (roleId === 4) return '/panel/preparacion';
    if (roleId === 5) return '/panel/comandero';
    if (roleId === 7) return facturacionHabilitada ? '/panel/facturacion' : '/panel/reportes';

    if (roleId === 6) {
      const permisos = this.getPermisos();
      if (permisos.length === 0) return '/login';
      for (const item of PERMISOS_FLAT) {
        if (item.key === 'facturacion' && !facturacionHabilitada) continue;
        if (permisos.includes(item.key)) {
          return item.route;
        }
      }
      return '/login';
    }

    return '/panel/dashboard';
  }

  /**
   * Ruta destino para el botón "Home" desde vistas de pantalla completa (POS, Comandero, Preparación).
   * Prefiere una pantalla dentro del panel con barra lateral; si no tiene ninguna, usa otra pantalla permitida.
   */
  getHomeRouteFromFullscreen(currentKey: string): string | null {
    const roleId = this.getRoleId();
    if (roleId === 1 || roleId === 2 || roleId === 3) {
      return '/panel/dashboard';
    }
    if (roleId === 7) {
      return '/panel/reportes';
    }
    if (roleId !== 6) {
      return null;
    }

    const permisos = this.getPermisos();
    // 1. Preferir Dashboard (Admin o Cajero) si lo tiene
    if (permisos.includes('dashboard') || permisos.includes('dashboard-cajero')) {
      return '/panel/dashboard';
    }
    // 2. Cualquier otra pantalla con sidebar (no fullscreen)
    const panelItem = PERMISOS_FLAT.find((p) => !FULLSCREEN_KEYS.has(p.key) && permisos.includes(p.key));
    if (panelItem) {
      return panelItem.route;
    }
    // 3. Otra pantalla fullscreen diferente a la actual
    const otherItem = PERMISOS_FLAT.find((p) => p.key !== currentKey && permisos.includes(p.key));
    return otherItem ? otherItem.route : null;
  }

  hasAnyPanelSidebarRoute(): boolean {
    const roleId = this.getRoleId();
    if (roleId === 1 || roleId === 2 || roleId === 3 || roleId === 7) return true;
    if (roleId !== 6) return false;
    const permisos = this.getPermisos();
    return PERMISOS_FLAT.some((p) => !FULLSCREEN_KEYS.has(p.key) && permisos.includes(p.key));
  }
}
