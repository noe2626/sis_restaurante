import { inject, PLATFORM_ID } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { isPlatformBrowser } from '@angular/common';
import CryptoJS from 'crypto-js';
import { environment } from '../../environments/environment';

export const loginGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);
  const platformId = inject(PLATFORM_ID);

  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  const token = localStorage.getItem('userToken');
  if (token) {
    const idSucursal = localStorage.getItem('idSucursal');
    if (idSucursal) {
      let roleId = 0;
      const encryptedIdTipo = localStorage.getItem('idTipo') || '';
      if (encryptedIdTipo) {
        try {
          roleId = parseInt(CryptoJS.AES.decrypt(encryptedIdTipo, environment.secretKey).toString(CryptoJS.enc.Utf8), 10);
        } catch {}
      }
      if (roleId === 3) {
        router.navigate(['/ventas']);
      } else if (roleId === 4) {
        router.navigate(['/panel/preparacion']);
      } else if (roleId === 5) {
        router.navigate(['/panel/comandero']);
      } else {
        router.navigate(['/panel/dashboard']);
      }
    } else {
      router.navigate(['/sucursales']);
    }
    return false;
  }

  return true;
};
