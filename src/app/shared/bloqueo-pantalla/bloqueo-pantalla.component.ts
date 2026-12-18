import { Component, ElementRef, Inject, OnDestroy, OnInit, PLATFORM_ID, ViewChild } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { BloqueoPantallaService } from '../../services/bloqueo-pantalla.service';
import { ConfiguracionSistemaService } from '../../services/configuracion-sistema.service';

@Component({
  selector: 'app-bloqueo-pantalla',
  templateUrl: './bloqueo-pantalla.component.html',
  styleUrl: './bloqueo-pantalla.component.css'
})
export class BloqueoPantallaComponent implements OnInit, OnDestroy {
  @ViewChild('claveInput') claveInput?: ElementRef<HTMLInputElement>;

  bloqueado: boolean = false;
  clave: string = '';
  mostrarClave: boolean = false;
  verificando: boolean = false;
  errorMsg: string = '';

  userName: string = '';
  roleLabel: string = 'Administrador';
  nombreNegocio: string = 'POSComandex';
  logoUrl: string | null = null;
  logoError: boolean = false;
  ahora: Date = new Date();

  private lockSub: Subscription | null = null;
  private configSub: Subscription | null = null;
  private clockTimer: any = null;

  constructor(
    private bloqueoService: BloqueoPantallaService,
    private authService: AuthService,
    private configService: ConfiguracionSistemaService,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    this.configSub = this.configService.config$.subscribe((cfg) => {
      this.nombreNegocio = cfg.nombre_negocio || 'POSComandex';
      this.logoUrl = cfg.logo_url_resuelta || null;
      this.logoError = false;
    });

    this.lockSub = this.bloqueoService.bloqueado$.subscribe((locked) => {
      this.bloqueado = locked;
      if (locked) {
        this.clave = '';
        this.mostrarClave = false;
        this.errorMsg = '';
        this.verificando = false;
        this.cargarDatosUsuario();
        this.iniciarReloj();
        setTimeout(() => this.claveInput?.nativeElement?.focus(), 80);
      } else {
        this.detenerReloj();
      }
    });
  }

  ngOnDestroy(): void {
    this.detenerReloj();
    if (this.lockSub) this.lockSub.unsubscribe();
    if (this.configSub) this.configSub.unsubscribe();
  }

  private cargarDatosUsuario(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.userName = localStorage.getItem('userName') || 'Usuario';
    const roleId = this.bloqueoService.obtenerRoleId();
    this.roleLabel = roleId === 1 ? 'Administrador' : (roleId === 2 ? 'Supervisor' : 'Usuario');
  }

  private iniciarReloj(): void {
    this.detenerReloj();
    if (isPlatformBrowser(this.platformId)) {
      this.ahora = new Date();
      this.clockTimer = setInterval(() => {
        this.ahora = new Date();
      }, 1000);
    }
  }

  private detenerReloj(): void {
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
  }

  desbloquear(): void {
    if (this.verificando) return;
    this.errorMsg = '';
    const valor = (this.clave || '').trim();
    if (valor.length < 4) {
      this.errorMsg = 'Ingresa tu contraseña o PIN (mínimo 4 caracteres).';
      return;
    }

    this.verificando = true;
    this.bloqueoService.desbloquearConClave(valor).subscribe({
      next: (res: any) => {
        this.verificando = false;
        if (!res || !res.success) {
          this.errorMsg = res?.message || 'Contraseña o PIN incorrectos.';
          this.clave = '';
          setTimeout(() => this.claveInput?.nativeElement?.focus(), 50);
        }
      },
      error: (err) => {
        this.verificando = false;
        if (err?.status === 401) {
          this.cerrarSesion();
          return;
        }
        this.errorMsg = err?.error?.message || 'Contraseña o PIN incorrectos.';
        this.clave = '';
        setTimeout(() => this.claveInput?.nativeElement?.focus(), 50);
      }
    });
  }

  cerrarSesion(): void {
    this.bloqueoService.limpiarBloqueo();
    this.authService.logout().subscribe({
      next: () => this.limpiarYRedirigir(),
      error: () => this.limpiarYRedirigir()
    });
  }

  private limpiarYRedirigir(): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('userToken');
      localStorage.removeItem('idUsuario');
      localStorage.removeItem('idTipo');
      localStorage.removeItem('userPermisos');
      localStorage.removeItem('idSucursal');
      localStorage.removeItem('sucursal');
      localStorage.removeItem('manejaIva');
      localStorage.removeItem('imprimeTicket');
      localStorage.removeItem('idCaja');
      localStorage.removeItem('caja');
      localStorage.removeItem('anchoTicketCaja');
      sessionStorage.removeItem('pcx_pantalla_bloqueada');
    }
    this.router.navigate(['/login']);
  }
}
