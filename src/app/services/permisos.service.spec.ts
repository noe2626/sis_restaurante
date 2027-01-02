import { TestBed } from '@angular/core/testing';
import CryptoJS from 'crypto-js';
import { environment } from '../../environments/environment';
import { PermisosService } from './permisos.service';

describe('PermisosService (Roles y Permisos Personalizados)', () => {
  let service: PermisosService;

  const setRole = (roleId: number) => {
    const enc = CryptoJS.AES.encrypt(String(roleId), environment.secretKey).toString();
    localStorage.setItem('idTipo', enc);
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(PermisosService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('resuelve correctamente accesos y ruta por defecto para roles estándar', () => {
    // Admin (1)
    setRole(1);
    expect(service.canAccess('dashboard')).toBeTrue();
    expect(service.canAccess('facturacion')).toBeTrue();
    expect(service.canAccess('usuarios')).toBeTrue();
    expect(service.getDefaultRoute(true)).toBe('/panel/dashboard');

    // Cajero (3)
    setRole(3);
    expect(service.canAccess('dashboard-cajero')).toBeTrue();
    expect(service.canAccess('dashboard')).toBeFalse();
    expect(service.canAccess('pos')).toBeTrue();
    expect(service.canAccess('usuarios')).toBeFalse();
    expect(service.getDefaultRoute(true)).toBe('/ventas');

    // Cocinero (4) y Mesero (5)
    setRole(4);
    expect(service.getDefaultRoute()).toBe('/panel/preparacion');
    expect(service.getHomeRouteFromFullscreen('preparacion')).toBeNull();

    setRole(5);
    expect(service.getDefaultRoute()).toBe('/panel/comandero');
    expect(service.getHomeRouteFromFullscreen('comandero')).toBeNull();

    // Contador (7)
    setRole(7);
    expect(service.canAccess('facturacion')).toBeTrue();
    expect(service.canAccess('reportes')).toBeTrue();
    expect(service.canAccess('pos')).toBeFalse();
    expect(service.getDefaultRoute(true)).toBe('/panel/facturacion');
    expect(service.getDefaultRoute(false)).toBe('/panel/reportes');
  });

  it('permite asignar dashboard-cajero independiente de dashboard al rol Personalizado (6)', () => {
    setRole(6);
    service.savePermisos(['dashboard-cajero', 'pos', 'clientes']);

    expect(service.canAccess('dashboard-cajero')).toBeTrue();
    expect(service.canAccess('dashboard')).toBeFalse();
    expect(service.canAccess('pos')).toBeTrue();
    expect(service.canAccess('usuarios')).toBeFalse();

    expect(service.getDefaultRoute(false)).toBe('/panel/dashboard');
    expect(service.getHomeRouteFromFullscreen('pos')).toBe('/panel/dashboard');
    expect(service.hasAnyPanelSidebarRoute()).toBeTrue();
  });

  it('redirige correctamente desde pantalla completa para rol Personalizado sin dashboard', () => {
    setRole(6);
    service.savePermisos(['comandero', 'preparacion']);

    expect(service.hasAnyPanelSidebarRoute()).toBeFalse();
    expect(service.getHomeRouteFromFullscreen('comandero')).toBe('/panel/preparacion');
    expect(service.getHomeRouteFromFullscreen('preparacion')).toBe('/panel/comandero');

    // Si solo tiene 1 pantalla fullscreen, no muestra botón Home
    service.savePermisos(['preparacion']);
    expect(service.getHomeRouteFromFullscreen('preparacion')).toBeNull();
  });

  it('omite facturacion en getDefaultRoute si facturacionHabilitada es false', () => {
    setRole(6);
    service.savePermisos(['facturacion', 'reportes']);

    expect(service.getDefaultRoute(false)).toBe('/panel/reportes');
    expect(service.getDefaultRoute(true)).toBe('/panel/facturacion');
  });

  it('regresa /login si un usuario personalizado no tiene permisos asignados', () => {
    setRole(6);
    service.savePermisos([]);
    expect(service.getDefaultRoute(true)).toBe('/login');
  });
});
