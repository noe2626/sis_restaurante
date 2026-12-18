import { Component, Inject, OnDestroy, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import CryptoJS from 'crypto-js';
import { environment } from '../../../environments/environment';
import { AccionAsistencia, AsistenciaService, PantallaConectada } from '../../services/asistencia.service';
import { SucursalesService } from '../../services/sucursales.service';
import { PermisosService } from '../../services/permisos.service';

declare var bootstrap: any;

@Component({
  selector: 'app-asistencia',
  templateUrl: './asistencia.component.html',
  styleUrl: './asistencia.component.css'
})
export class AsistenciaComponent implements OnInit, OnDestroy {
  tabActiva: 'checador' | 'historial' | 'nomina' = 'checador';
  roleId: number = 0;
  sucursales: Array<{ id: number; nombre: string }> = [];
  idSucursalActual: number = 0;

  // Reloj en tiempo real
  ahora: Date = new Date();
  private clockTimer: any = null;
  private actSub: Subscription | null = null;

  // Equipos físicos autorizados como Checador
  terminales: any[] = [];
  terminalActualId: number | null = null;
  cargandoTerminales: boolean = false;
  autorizandoEquipo: boolean = false;

  // Selector de pantalla local para abrir la ventana Kiosco
  pantallasDisponibles: PantallaConectada[] = [];
  pantallaSeleccionadaId: string = '';
  detectandoPantallas: boolean = false;
  soportaPantallas: boolean = false;
  esElectron: boolean = false;

  // Kiosco compartido (Checador por PIN / Contraseña)
  empleadosKiosco: any[] = [];
  kioscoUserId: number | null = null;
  kioscoClave: string = '';
  kioscoNotas: string = '';
  checandoKiosco: boolean = false;

  // Personal hoy
  turnosHoy: any[] = [];
  resumenHoy = { en_turno: 0, en_descanso: 0, completados_hoy: 0 };
  cargandoHoy: boolean = false;

  // Historial
  historial: any[] = [];
  cargandoHistorial: boolean = false;
  filtrosHist = {
    idSucursal: 0,
    fecha_inicio: '',
    fecha_fin: '',
    idUser: 0,
    estatus: 'todos'
  };

  // Resumen Nómina
  resumenNomina: any[] = [];
  totalesNomina = {
    empleados: 0,
    turnos_completados: 0,
    turnos_abiertos: 0,
    minutos_trabajados: 0,
    horas_formato: '0h 00m',
    estimado_pago: 0
  };
  cargandoNomina: boolean = false;
  filtrosNomina = {
    idSucursal: 0,
    fecha_inicio: '',
    fecha_fin: ''
  };

  // Modal editar / cerrar turno
  turnoEditando: any = null;
  editForm = {
    hora_entrada: '',
    hora_salida: '',
    minutos_descanso: 0,
    notas: ''
  };
  guardandoEdicion: boolean = false;

  constructor(
    private asistenciaService: AsistenciaService,
    private sucursalesService: SucursalesService,
    private permisosService: PermisosService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    this.roleId = this.obtenerRoleId();
    if (isPlatformBrowser(this.platformId)) {
      this.idSucursalActual = parseInt(localStorage.getItem('idSucursal') || '0', 10) || 0;
      this.clockTimer = setInterval(() => {
        this.ahora = new Date();
      }, 1000);
    }

    this.aplicarPeriodoRapido('semana', false);
    const hoy = new Date();
    const hace7 = new Date();
    hace7.setDate(hoy.getDate() - 7);
    this.filtrosHist.fecha_inicio = this.formatDate(hace7);
    this.filtrosHist.fecha_fin = this.formatDate(hoy);

    this.cargarSucursales();
    this.cargarTerminales();
    this.cargarEmpleadosKiosco();
    this.cargarHoy();

    this.soportaPantallas = this.asistenciaService.soportaDeteccionPantallas();
    this.esElectron = this.asistenciaService.esElectronDesktop();
    const guardada = this.asistenciaService.getPantallaGuardada();
    if (guardada) {
      this.pantallaSeleccionadaId = guardada.id;
      this.pantallasDisponibles = [guardada];
    }
    if (this.esElectron) {
      this.detectarPantallas(true);
    }

    this.actSub = this.asistenciaService.asistenciaActualizada$.subscribe(() => {
      this.cargarEmpleadosKiosco();
      this.cargarHoy();
      this.cargarTerminales();
    });
  }

  ngOnDestroy(): void {
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
    if (this.actSub) {
      this.actSub.unsubscribe();
      this.actSub = null;
    }
  }

  get puedeEditar(): boolean {
    return this.roleId === 1 || this.roleId === 2 || this.permisosService.canAccess('asistencia', [1, 2]);
  }

  get empleadoKioscoSeleccionado(): any | null {
    if (!this.kioscoUserId) return null;
    return this.empleadosKiosco.find(e => Number(e.id) === Number(this.kioscoUserId)) || null;
  }

  private obtenerRoleId(): number {
    if (!isPlatformBrowser(this.platformId)) return 0;
    try {
      const enc = localStorage.getItem('idTipo') || '';
      if (!enc) return 0;
      return parseInt(CryptoJS.AES.decrypt(enc, environment.secretKey).toString(CryptoJS.enc.Utf8), 10) || 0;
    } catch {
      return 0;
    }
  }

  private formatDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private toDateTimeLocalInput(raw: string | null | undefined): string {
    if (!raw) return '';
    const d = new Date(raw.replace(' ', 'T'));
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  formatMinutos(min: number | null | undefined): string {
    const m = Math.max(0, Number(min) || 0);
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return `${h}h ${String(rem).padStart(2, '0')}m`;
  }

  cambiarTab(tab: 'checador' | 'historial' | 'nomina'): void {
    this.tabActiva = tab;
    if (tab === 'checador') {
      this.cargarTerminales();
      this.cargarEmpleadosKiosco();
      this.cargarHoy();
    } else if (tab === 'historial') {
      this.cargarHistorial();
    } else if (tab === 'nomina') {
      this.cargarResumenNomina();
    }
  }

  cargarSucursales(): void {
    const obs = this.roleId === 1
      ? this.sucursalesService.getAllSucursales()
      : this.sucursalesService.getSucursalesByUsuario();

    obs.subscribe({
      next: (res: any) => {
        const raw = Array.isArray(res) ? res : (res?.data || res?.sucursales || []);
        this.sucursales = raw
          .map((s: any) => ({
            id: Number(s.idSucursal ?? s.id ?? 0),
            nombre: s.sucursal || s.nombre || 'Sucursal'
          }))
          .filter((s: any) => s.id > 0);
      },
      error: () => {
        this.sucursales = [];
      }
    });
  }

  get terminalActual(): any | null {
    if (!this.terminalActualId) return null;
    return this.terminales.find((t) => Number(t.id) === Number(this.terminalActualId)) || null;
  }

  cargarTerminales(): void {
    this.cargandoTerminales = true;
    this.asistenciaService.listarTerminales().subscribe({
      next: (res: any) => {
        this.cargandoTerminales = false;
        if (res && res.success) {
          this.terminales = res.data || [];
          this.terminalActualId = res.terminal_actual_id ? Number(res.terminal_actual_id) : null;
        }
      },
      error: () => {
        this.cargandoTerminales = false;
      }
    });
  }

  abrirModalAutorizarEquipo(): void {
    const opcionesSucursal = this.sucursales
      .map((s) => `<option value="${s.id}" ${s.id === this.idSucursalActual ? 'selected' : ''}>${s.nombre}</option>`)
      .join('');

    Swal.fire({
      title: 'Autorizar este equipo como Checador',
      html: `
        <div class="text-start">
          <p class="small text-muted mb-3">
            Solo las computadoras autorizadas mostrarán el botón <strong>Checador de Personal</strong> (en el Login y en la barra). Así evitas que los empleados chequen desde su casa en versión web.
          </p>
          <div class="mb-3">
            <label class="form-label small fw-bold">Nombre de este equipo *</label>
            <input id="swal-term-nombre" type="text" class="form-control" placeholder="Ej. PC Caja Principal, Tablet Recepción" maxlength="100">
          </div>
          <div>
            <label class="form-label small fw-bold">Sucursal asignada *</label>
            <select id="swal-term-sucursal" class="form-select">${opcionesSucursal}</select>
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: '<i class="bi bi-shield-check me-1"></i> Autorizar este equipo',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#16a34a',
      preConfirm: () => {
        const nombre = (document.getElementById('swal-term-nombre') as HTMLInputElement)?.value?.trim() || '';
        const idSucursal = parseInt((document.getElementById('swal-term-sucursal') as HTMLSelectElement)?.value || '0', 10);
        if (nombre.length < 2) {
          Swal.showValidationMessage('Escribe un nombre identificador para este equipo.');
          return false;
        }
        if (!idSucursal) {
          Swal.showValidationMessage('Selecciona una sucursal.');
          return false;
        }
        return { nombre, idSucursal };
      }
    }).then((result) => {
      if (!result.isConfirmed || !result.value) return;
      this.autorizandoEquipo = true;
      this.asistenciaService.autorizarEsteEquipo(result.value.nombre, result.value.idSucursal).subscribe({
        next: (res: any) => {
          this.autorizandoEquipo = false;
          if (res && res.success) {
            Swal.fire({
              icon: 'success',
              title: 'Equipo autorizado',
              text: `"${result.value.nombre}" ya puede usarse como Checador de Personal incluso desde la pantalla de Login.`,
              confirmButtonColor: '#0b1e3d'
            });
            this.cargarTerminales();
          } else {
            Swal.fire('Atención', res?.message || 'No se pudo autorizar el equipo.', 'warning');
          }
        },
        error: (err) => {
          this.autorizandoEquipo = false;
          Swal.fire('Error', err?.error?.message || 'No se pudo autorizar el equipo.', 'error');
        }
      });
    });
  }

  revocarTerminal(term: any): void {
    const esEste = Number(term.id) === Number(this.terminalActualId);
    Swal.fire({
      title: `¿Revocar "${term.nombre}"?`,
      text: esEste
        ? 'Este navegador dejará de mostrar el Checador de Personal inmediatamente.'
        : 'Ese equipo dejará de poder registrar asistencias de inmediato.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Sí, revocar',
      cancelButtonText: 'Cancelar'
    }).then((r) => {
      if (!r.isConfirmed) return;
      this.asistenciaService.revocarTerminal(term.id, esEste).subscribe({
        next: (res: any) => {
          if (res && res.success) {
            Swal.fire({ icon: 'success', title: 'Equipo revocado', showConfirmButton: false, timer: 1400 });
            this.cargarTerminales();
          }
        },
        error: (err) => {
          Swal.fire('Error', err?.error?.message || 'No se pudo revocar el equipo.', 'error');
        }
      });
    });
  }

  abrirChecadorKiosco(): void {
    this.asistenciaService.abrirVentanaKiosco();
  }

  async detectarPantallas(silencioso: boolean = false): Promise<void> {
    if (this.detectandoPantallas) return;
    this.detectandoPantallas = true;
    const res = await this.asistenciaService.detectarPantallas();
    this.detectandoPantallas = false;

    if (res.ok) {
      this.pantallasDisponibles = res.pantallas;
      const guardada = this.asistenciaService.getPantallaGuardada();
      if (guardada && !this.pantallasDisponibles.some((p) => p.id === guardada.id)) {
        this.pantallaSeleccionadaId = '';
        this.asistenciaService.setPantallaGuardada(null);
      } else if (guardada) {
        // Actualizar coordenadas por si cambió la disposición de monitores
        const match = this.pantallasDisponibles.find((p) => p.id === guardada.id);
        if (match) {
          this.asistenciaService.setPantallaGuardada(match);
        }
      }

      if (!silencioso) {
        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: `${res.pantallas.length} pantalla(s) detectada(s)`,
          showConfirmButton: false,
          timer: 1800
        });
      }
    } else if (!silencioso) {
      Swal.fire('Detección de pantallas', res.message || 'No se pudieron detectar pantallas adicionales.', 'info');
    }
  }

  onCambioPantalla(): void {
    if (!this.pantallaSeleccionadaId) {
      this.asistenciaService.setPantallaGuardada(null);
      return;
    }
    const sel = this.pantallasDisponibles.find((p) => p.id === this.pantallaSeleccionadaId) || null;
    this.asistenciaService.setPantallaGuardada(sel);
  }

  cargarEmpleadosKiosco(): void {
    this.asistenciaService.empleadosChecador(this.idSucursalActual).subscribe({
      next: (res: any) => {
        this.empleadosKiosco = res?.success ? (res.data || []) : [];
      },
      error: () => {
        this.empleadosKiosco = [];
      }
    });
  }

  checarEnKiosco(accion: AccionAsistencia): void {
    if (!this.kioscoUserId) {
      Swal.fire('Selecciona empleado', 'Elige primero al empleado que va a checar.', 'warning');
      return;
    }
    if (!this.kioscoClave.trim()) {
      Swal.fire('PIN o contraseña requerido', 'Ingresa el PIN de checador o la contraseña del empleado.', 'warning');
      return;
    }

    this.checandoKiosco = true;
    this.asistenciaService.checarKiosco({
      idUser: this.kioscoUserId,
      clave: this.kioscoClave.trim(),
      accion,
      idSucursal: this.idSucursalActual,
      notas: this.kioscoNotas.trim() || undefined
    }).subscribe({
      next: (res: any) => {
        this.checandoKiosco = false;
        if (res && res.success) {
          this.kioscoClave = '';
          this.kioscoNotas = '';
          Swal.fire({
            icon: 'success',
            title: 'Checada registrada',
            text: res.message,
            showConfirmButton: false,
            timer: 1900
          });
          this.cargarEmpleadosKiosco();
          this.cargarHoy();
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo checar.', 'warning');
        }
      },
      error: (err) => {
        this.checandoKiosco = false;
        Swal.fire('Error', err?.error?.message || 'PIN o contraseña incorrectos.', 'error');
      }
    });
  }

  cargarHoy(): void {
    this.cargandoHoy = true;
    this.asistenciaService.hoy(this.idSucursalActual).subscribe({
      next: (res: any) => {
        this.cargandoHoy = false;
        if (res && res.success) {
          this.turnosHoy = res.data || [];
          if (res.resumen) this.resumenHoy = res.resumen;
        }
      },
      error: () => {
        this.cargandoHoy = false;
      }
    });
  }

  cargarHistorial(): void {
    this.cargandoHistorial = true;
    this.asistenciaService.historial(this.filtrosHist).subscribe({
      next: (res: any) => {
        this.cargandoHistorial = false;
        this.historial = res?.success ? (res.data || []) : [];
      },
      error: (err) => {
        this.cargandoHistorial = false;
        Swal.fire('Error', err?.error?.message || 'No se pudo consultar el historial.', 'error');
      }
    });
  }

  aplicarPeriodoRapido(periodo: 'semana' | 'semana_pasada' | 'quincena' | 'mes', recargar: boolean = true): void {
    const hoy = new Date();
    let ini = new Date(hoy);
    let fin = new Date(hoy);

    if (periodo === 'semana') {
      const dia = hoy.getDay(); // 0=Dom..6=Sab
      const diffLunes = dia === 0 ? -6 : 1 - dia;
      ini.setDate(hoy.getDate() + diffLunes);
    } else if (periodo === 'semana_pasada') {
      const dia = hoy.getDay();
      const diffLunes = dia === 0 ? -13 : -6 - dia;
      ini.setDate(hoy.getDate() + diffLunes);
      fin = new Date(ini);
      fin.setDate(ini.getDate() + 6);
    } else if (periodo === 'quincena') {
      if (hoy.getDate() <= 15) {
        ini = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
      } else {
        ini = new Date(hoy.getFullYear(), hoy.getMonth(), 16);
      }
    } else if (periodo === 'mes') {
      ini = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    }

    this.filtrosNomina.fecha_inicio = this.formatDate(ini);
    this.filtrosNomina.fecha_fin = this.formatDate(fin);
    if (recargar) {
      this.cargarResumenNomina();
    }
  }

  cargarResumenNomina(): void {
    this.cargandoNomina = true;
    this.asistenciaService.resumenNomina(this.filtrosNomina).subscribe({
      next: (res: any) => {
        this.cargandoNomina = false;
        if (res && res.success) {
          this.resumenNomina = res.data || [];
          if (res.totales) this.totalesNomina = res.totales;
        }
      },
      error: (err) => {
        this.cargandoNomina = false;
        Swal.fire('Error', err?.error?.message || 'No se pudo consultar el resumen de horas.', 'error');
      }
    });
  }

  abrirModalEditarTurno(turno: any): void {
    this.turnoEditando = turno;
    this.editForm = {
      hora_entrada: this.toDateTimeLocalInput(turno.hora_entrada),
      hora_salida: turno.hora_salida ? this.toDateTimeLocalInput(turno.hora_salida) : this.toDateTimeLocalInput(new Date().toISOString()),
      minutos_descanso: Number(turno.minutos_descanso) || 0,
      notas: turno.notas || ''
    };
    const el = document.getElementById('editarTurnoModal');
    if (el) new bootstrap.Modal(el).show();
  }

  guardarEdicionTurno(): void {
    if (!this.turnoEditando || !this.editForm.hora_entrada) return;
    this.guardandoEdicion = true;

    this.asistenciaService.actualizarTurno(this.turnoEditando.id, {
      hora_entrada: this.editForm.hora_entrada.replace('T', ' ') + ':00',
      hora_salida: this.editForm.hora_salida ? (this.editForm.hora_salida.replace('T', ' ') + ':00') : null,
      minutos_descanso: Number(this.editForm.minutos_descanso) || 0,
      notas: this.editForm.notas
    }).subscribe({
      next: (res: any) => {
        this.guardandoEdicion = false;
        if (res && res.success) {
          const el = document.getElementById('editarTurnoModal');
          if (el) bootstrap.Modal.getInstance(el)?.hide();
          Swal.fire({ icon: 'success', title: 'Turno actualizado', showConfirmButton: false, timer: 1300 });
          this.cargarHoy();
          this.cargarEmpleadosKiosco();
          if (this.tabActiva === 'historial') this.cargarHistorial();
          if (this.tabActiva === 'nomina') this.cargarResumenNomina();
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo actualizar el turno.', 'warning');
        }
      },
      error: (err) => {
        this.guardandoEdicion = false;
        Swal.fire('Error', err?.error?.message || 'Error al actualizar el turno.', 'error');
      }
    });
  }

  cancelarTurno(turno: any): void {
    Swal.fire({
      title: '¿Cancelar registro de turno?',
      input: 'text',
      inputLabel: 'Motivo de cancelación *',
      inputPlaceholder: 'Ej. Registro duplicado o de prueba',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Sí, cancelar',
      cancelButtonText: 'Volver',
      inputValidator: (v) => (!v || !v.trim() ? 'Escribe un motivo.' : null)
    }).then((resSwal) => {
      if (!resSwal.isConfirmed || !resSwal.value) return;
      this.asistenciaService.cancelarTurno(turno.id, resSwal.value).subscribe({
        next: (res: any) => {
          if (res && res.success) {
            Swal.fire({ icon: 'success', title: 'Turno cancelado', showConfirmButton: false, timer: 1300 });
            this.cargarHoy();
            this.cargarEmpleadosKiosco();
            this.cargarHistorial();
          }
        },
        error: (err) => {
          Swal.fire('Error', err?.error?.message || 'No se pudo cancelar el turno.', 'error');
        }
      });
    });
  }

  imprimirResumen(): void {
    if (isPlatformBrowser(this.platformId)) {
      window.print();
    }
  }
}
