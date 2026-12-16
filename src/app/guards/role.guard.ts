import { inject, PLATFORM_ID } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { isPlatformBrowser } from '@angular/common';
import Swal from 'sweetalert2';
import { PermisosService } from '../services/permisos.service';

export const roleGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);
  const platformId = inject(PLATFORM_ID);
  const permisosService = inject(PermisosService);

  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  const roleId = permisosService.getRoleId();
  if (!roleId) {
    router.navigate(['/login']);
    return false;
  }

  const allowedRoles = route.data?.['roles'] as Array<number> | undefined;
  const permisoKey = route.data?.['permiso'] as string | undefined;

  if (roleId === 6) {
    if (permisoKey && permisosService.canAccess(permisoKey, allowedRoles)) {
      return true;
    }
  } else if (allowedRoles && allowedRoles.includes(roleId)) {
    return true;
  }

  const destino = permisosService.getDefaultRoute();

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
