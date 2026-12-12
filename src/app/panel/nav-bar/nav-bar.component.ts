import { Component, OnInit, OnDestroy, Inject, PLATFORM_ID } from '@angular/core';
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

@Component({
  selector: 'app-nav-bar',
  templateUrl: './nav-bar.component.html',
  styleUrl: './nav-bar.component.css'
})
export class NavBarComponent implements OnInit, OnDestroy {
  sucursalNombre: string = '';
  userSucursales: any[] = [];
  roleId: number = 0;
  nombreNegocio: string = 'Mi Restaurante';
  logoUrl: string | null = null;
  logoError: boolean = false;
  menuAbierto: boolean = false;
  private configSub: Subscription | null = null;
  private routerSub: Subscription | null = null;

  constructor(
    private authService: AuthService,
    private router: Router,
    private sucursalesService: SucursalesService,
    private configService: ConfiguracionSistemaService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    this.configSub = this.configService.config$.subscribe((cfg) => {
      this.nombreNegocio = cfg.nombre_negocio || 'Mi Restaurante';
      this.logoUrl = cfg.logo_url_resuelta || null;
      this.logoError = false;
    });
    this.routerSub = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        this.menuAbierto = false;
      });
    if (isPlatformBrowser(this.platformId)) {
      this.sucursalNombre = localStorage.getItem('sucursal') || '';

      const encryptedIdTipo = localStorage.getItem('idTipo') || '';
      if (encryptedIdTipo) {
        try {
          this.roleId = parseInt(CryptoJS.AES.decrypt(encryptedIdTipo, environment.secretKey).toString(CryptoJS.enc.Utf8));
        } catch (e) {
          console.error('Error decrypting role in navbar:', e);
        }
      }

      this.cargarSucursales();
    }
  }

  ngOnDestroy(): void {
    if (this.configSub) {
      this.configSub.unsubscribe();
    }
    if (this.routerSub) {
      this.routerSub.unsubscribe();
    }
  }

  toggleMenu(): void {
    this.menuAbierto = !this.menuAbierto;
  }

  cerrarMenu(): void {
    this.menuAbierto = false;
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
        return; // No-op si ya está en la sucursal seleccionada
      }

      Swal.fire({
        title: '¿Cambiar de sucursal?',
        text: `¿Estás seguro de que deseas cambiar a la sucursal "${suc.sucursal}"? Tu caja actual de esta sucursal permanecerá abierta para que puedas retomarla cuando regreses.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#3085d6',
        cancelButtonColor: '#d33',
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

