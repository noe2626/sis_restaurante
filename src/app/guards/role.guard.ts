import { inject, PLATFORM_ID } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { isPlatformBrowser } from '@angular/common';
import Swal from 'sweetalert2';
import { PermisosService } from '../services/permisos.service';
import { ConfiguracionSistemaService } from '../services/configuracion-sistema.service';

export const roleGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);
  const platformId = inject(PLATFORM_ID);
  const permisosService = inject(PermisosService);
  const configService = inject(ConfiguracionSistemaService);

  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  const roleId = permisosService.getRoleId();
  if (!roleId) {
    router.navigate(['/login']);
    return false;
  }

  const facturacionHabilitada = !!configService.getConfigSync().facturacion_habilitada;

  // Bloquear acceso directo por URL a Facturación si Facturama no está configurado/activo
  if (route.data?.['requireFacturacion'] && !facturacionHabilitada) {
    const destino = permisosService.getDefaultRoute(false);
    Swal.fire({
      icon: 'info',
      title: 'Facturación no habilitada',
      text: 'Para usar el módulo de Facturación primero configura y activa tu cuenta de Facturama en Configuración del Sistema.',
      confirmButtonColor: '#0b1e3d'
    });
    if (state.url !== destino) {
      router.navigate([destino]);
    }
    return false;
  }

  const allowedRoles = route.data?.['roles'] as Array<number> | undefined;
  const permisoKey = route.data?.['permiso'] as string | undefined;
  const permisosAny = route.data?.['permisos'] as Array<string> | undefined;

  if (roleId === 6) {
    if (permisosAny && permisosAny.length > 0) {
      if (permisosAny.some((k) => permisosService.canAccess(k, allowedRoles))) {
        return true;
      }
    } else if (permisoKey && permisosService.canAccess(permisoKey, allowedRoles)) {
      return true;
    }
  } else if (allowedRoles && allowedRoles.includes(roleId)) {
    return true;
  }

  const destino = permisosService.getDefaultRoute(facturacionHabilitada);

  Swal.fire({
    icon: 'error',
    title: 'Acceso Denegado',
    text: destino === '/login'
      ? 'Tu usuario no tiene pantallas asignadas. Contacta al administrador.'
      : 'No tienes permisos para acceder a esta sección.',
    confirmButtonColor: '#0b1e3d',
    timer: 3000,
    timerProgressBar: true
  });

  if (destino === '/login') {
    localStorage.removeItem('userToken');
    localStorage.removeItem('idUsuario');
    localStorage.removeItem('idTipo');
    localStorage.removeItem('userPermisos');
    localStorage.removeItem('idSucursal');
    localStorage.removeItem('sucursal');
    router.navigate(['/login']);
    return false;
  }

  if (state.url !== destino) {
    router.navigate([destino]);
  }
  return false;
};
