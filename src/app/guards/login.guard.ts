import { inject, PLATFORM_ID } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { isPlatformBrowser } from '@angular/common';
import { PermisosService } from '../services/permisos.service';

export const loginGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);
  const platformId = inject(PLATFORM_ID);
  const permisosService = inject(PermisosService);

  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  const token = localStorage.getItem('userToken');
  if (token) {
    const idSucursal = localStorage.getItem('idSucursal');
    if (idSucursal) {
      const destino = permisosService.getDefaultRoute();
      if (destino && destino !== '/login') {
        router.navigate([destino]);
        return false;
      }
      return true;
    } else {
      router.navigate(['/sucursales']);
      return false;
    }
  }

  return true;
};
