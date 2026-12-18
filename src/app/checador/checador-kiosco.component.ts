import { Component, Inject, OnDestroy, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { AccionAsistencia, AsistenciaService, TerminalKioscoInfo } from '../services/asistencia.service';
import { ConfiguracionSistemaService } from '../services/configuracion-sistema.service';

@Component({
  selector: 'app-checador-kiosco',
  templateUrl: './checador-kiosco.component.html',
  styleUrl: './checador-kiosco.component.css'
})
export class ChecadorKioscoComponent implements OnInit, OnDestroy {
  verificando: boolean = true;
  autorizado: boolean = false;
  terminal: TerminalKioscoInfo | null = null;

  nombreNegocio: string = 'POSComandex';
  logoUrl: string | null = null;
  logoError: boolean = false;

  empleados: any[] = [];
  cargando: boolean = false;
  procesando: boolean = false;

  selectedUserId: number | null = null;
  clave: string = '';
  notas: string = '';

  feedbackTipo: 'success' | 'error' | null = null;
  feedbackMsg: string = '';
  private feedbackTimer: any = null;

  ahora: Date = new Date();

  private clockTimer: any = null;
  private refreshTimer: any = null;
  private configSub: Subscription | null = null;

  constructor(
    private asistenciaService: AsistenciaService,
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

    if (isPlatformBrowser(this.platformId)) {
      document.title = 'Checador de Personal — ' + this.nombreNegocio;
      document.documentElement.requestFullscreen?.().catch(() => {});

      this.clockTimer = setInterval(() => {
        this.ahora = new Date();
      }, 1000);

      this.validarYCargar();

      this.refreshTimer = setInterval(() => {
        if (this.autorizado && !this.procesando) {
          this.cargarEmpleados(true);
        }
      }, 60000);
    }
  }

  ngOnDestroy(): void {
    if (this.clockTimer) clearInterval(this.clockTimer);
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    if (this.feedbackTimer) clearTimeout(this.feedbackTimer);
    if (this.configSub) this.configSub.unsubscribe();
  }

  get empleadoSeleccionado(): any | null {
    if (!this.selectedUserId) return null;
    return this.empleados.find((e) => Number(e.id) === Number(this.selectedUserId)) || null;
  }

  get empleadosActivos(): any[] {
    return this.empleados.filter((e) => e.estatus_actual === 'en_turno' || e.estatus_actual === 'en_descanso');
  }

  get totalEnTurno(): number {
    return this.empleados.filter((e) => e.estatus_actual === 'en_turno').length;
  }

  get totalEnDescanso(): number {
    return this.empleados.filter((e) => e.estatus_actual === 'en_descanso').length;
  }

  validarYCargar(): void {
    this.verificando = true;
    const token = this.asistenciaService.getTerminalToken();
    if (!token) {
      this.verificando = false;
      this.autorizado = false;
      return;
    }

    this.asistenciaService.kioscoEmpleados().subscribe({
      next: (res: any) => {
        this.verificando = false;
        if (res && res.success) {
          this.autorizado = true;
          this.empleados = res.data || [];
          this.terminal = res.terminal || this.asistenciaService.getTerminalAutorizadaSync();
        } else {
          this.autorizado = false;
        }
      },
      error: (err) => {
        this.verificando = false;
        if (err?.status === 403) {
          this.asistenciaService.clearTerminalToken();
        }
        this.autorizado = false;
      }
    });
  }

  cargarEmpleados(silencioso: boolean = false): void {
    if (!silencioso) this.cargando = true;
    this.asistenciaService.kioscoEmpleados().subscribe({
      next: (res: any) => {
        this.cargando = false;
        if (res && res.success) {
          this.empleados = res.data || [];
          if (res.terminal) this.terminal = res.terminal;
        }
      },
      error: (err) => {
        this.cargando = false;
        if (err?.status === 403) {
          this.asistenciaService.clearTerminalToken();
          this.autorizado = false;
        }
      }
    });
  }

  seleccionarDesdeLista(emp: any): void {
    this.selectedUserId = Number(emp.id);
    this.clave = '';
    this.feedbackTipo = null;
    this.feedbackMsg = '';
  }

  agregarDigito(d: string): void {
    if (this.procesando) return;
    if (this.clave.length < 24) {
      this.clave += d;
    }
  }

  borrarDigito(): void {
    if (this.procesando) return;
    this.clave = this.clave.slice(0, -1);
  }

  limpiarClave(): void {
    if (this.procesando) return;
    this.clave = '';
  }

  onEnterClave(): void {
    const emp = this.empleadoSeleccionado;
    if (!emp || this.procesando) return;
    if (emp.estatus_actual === 'fuera') {
      this.marcar('entrada');
    } else if (emp.estatus_actual === 'en_descanso') {
      this.marcar('fin_descanso');
    } else {
      this.marcar('salida');
    }
  }

  private mostrarFeedback(tipo: 'success' | 'error', msg: string): void {
    this.feedbackTipo = tipo;
    this.feedbackMsg = msg;
    if (this.feedbackTimer) clearTimeout(this.feedbackTimer);
    if (tipo === 'success') {
      this.feedbackTimer = setTimeout(() => {
        this.feedbackTipo = null;
        this.feedbackMsg = '';
      }, 6000);
    }
  }

  marcar(accion: AccionAsistencia): void {
    if (this.procesando) return;
    this.feedbackTipo = null;
    this.feedbackMsg = '';

    if (!this.selectedUserId) {
      this.mostrarFeedback('error', 'Selecciona primero tu nombre de la lista.');
      return;
    }
    if (!this.clave || this.clave.trim().length < 4) {
      this.mostrarFeedback('error', 'Ingresa tu PIN (4 a 6 dígitos) o tu contraseña.');
      return;
    }

    this.procesando = true;
    this.asistenciaService.kioscoChecar({
      idUser: Number(this.selectedUserId),
      clave: this.clave.trim(),
      accion,
      notas: this.notas.trim() || undefined
    }).subscribe({
      next: (res: any) => {
        this.procesando = false;
        if (res && res.success) {
          this.mostrarFeedback('success', res.message || 'Marcación registrada correctamente.');
          this.clave = '';
          this.notas = '';
          this.selectedUserId = null;
          this.cargarEmpleados(true);
        } else {
          this.mostrarFeedback('error', res?.message || 'No se pudo registrar la marcación.');
        }
      },
      error: (err) => {
        this.procesando = false;
        if (err?.status === 403 && String(err?.error?.message || '').toLowerCase().includes('equipo')) {
          this.asistenciaService.clearTerminalToken();
          this.autorizado = false;
          return;
        }
        this.mostrarFeedback('error', err?.error?.message || 'PIN o contraseña incorrectos.');
        this.clave = '';
      }
    });
  }

  cerrarVentanaOVolver(): void {
    if (isPlatformBrowser(this.platformId)) {
      const electronAPI = (window as any).electronAPI;
      if (electronAPI?.closeKioscoWindow) {
        electronAPI.closeKioscoWindow().catch(() => window.close());
        return;
      }
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      if (window.opener && !window.opener.closed) {
        window.close();
        return;
      }
      window.close();
    }
    this.router.navigate(['/login']);
  }
}
