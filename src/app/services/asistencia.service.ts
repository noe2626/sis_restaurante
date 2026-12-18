import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, of, Subject } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import CryptoJS from 'crypto-js';
import { environment } from '../../environments/environment';

export type AccionAsistencia = 'entrada' | 'inicio_descanso' | 'fin_descanso' | 'salida';

export interface TerminalKioscoInfo {
  id: number;
  nombre: string;
  idSucursal: number;
  sucursal: string;
}

export interface PantallaConectada {
  id: string;
  label: string;
  isPrimary: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

@Injectable({
  providedIn: 'root'
})
export class AsistenciaService {
  private apiUrl = environment.urlApi;
  private readonly STORAGE_KEY = 'pcx_checador_token';
  private readonly DISPLAY_STORAGE_KEY = 'pcx_checador_display';
  private readonly POS_DISPLAY_STORAGE_KEY = 'pcx_pos_display';

  private terminalAutorizadaSubject = new BehaviorSubject<TerminalKioscoInfo | null>(null);
  public terminalAutorizada$ = this.terminalAutorizadaSubject.asObservable();

  private asistenciaActualizadaSubject = new Subject<void>();
  public asistenciaActualizada$ = this.asistenciaActualizadaSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  private getAuthHeaders(incluirTokenTerminal: boolean = false): HttpHeaders {
    const token = isPlatformBrowser(this.platformId) ? (localStorage.getItem('userToken') || '') : '';
    let headers = new HttpHeaders().set('Authorization', `Bearer ${token}`);
    if (incluirTokenTerminal) {
      const termToken = this.getTerminalToken();
      if (termToken) {
        headers = headers.set('X-Checador-Token', termToken);
      }
    }
    return headers;
  }

  private getKioscoHeaders(): HttpHeaders {
    const termToken = this.getTerminalToken();
    return new HttpHeaders().set('X-Checador-Token', termToken);
  }

  getTerminalToken(): string {
    if (!isPlatformBrowser(this.platformId)) return '';
    return localStorage.getItem(this.STORAGE_KEY) || '';
  }

  setTerminalToken(token: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    localStorage.setItem(this.STORAGE_KEY, token);
  }

  clearTerminalToken(): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem(this.STORAGE_KEY);
    }
    this.terminalAutorizadaSubject.next(null);
  }

  getTerminalAutorizadaSync(): TerminalKioscoInfo | null {
    return this.terminalAutorizadaSubject.value;
  }

  esElectronDesktop(): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    return Boolean((window as any).electronAPI?.isElectron?.());
  }

  soportaDeteccionPantallas(): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    const api = (window as any).electronAPI;
    return Boolean(api?.getDisplays) || ('getScreenDetails' in window);
  }

  getPantallaGuardada(): PantallaConectada | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      const raw = localStorage.getItem(this.DISPLAY_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.id) return parsed as PantallaConectada;
      return null;
    } catch {
      return null;
    }
  }

  setPantallaGuardada(pantalla: PantallaConectada | null): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (!pantalla) {
      localStorage.removeItem(this.DISPLAY_STORAGE_KEY);
    } else {
      localStorage.setItem(this.DISPLAY_STORAGE_KEY, JSON.stringify(pantalla));
    }
  }

  getPantallaPosGuardada(): PantallaConectada | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      const raw = localStorage.getItem(this.POS_DISPLAY_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.id) return parsed as PantallaConectada;
      return null;
    } catch {
      return null;
    }
  }

  setPantallaPosGuardada(pantalla: PantallaConectada | null): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (!pantalla) {
      localStorage.removeItem(this.POS_DISPLAY_STORAGE_KEY);
    } else {
      localStorage.setItem(this.POS_DISPLAY_STORAGE_KEY, JSON.stringify(pantalla));
    }
  }

  esAdminOSupervisor(): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    try {
      const enc = localStorage.getItem('idTipo') || '';
      if (!enc) return false;
      const roleId = parseInt(CryptoJS.AES.decrypt(enc, environment.secretKey).toString(CryptoJS.enc.Utf8), 10) || 0;
      return roleId === 1 || roleId === 2;
    } catch {
      return false;
    }
  }

  abrirPuntoDeVenta(): void {
    if (!isPlatformBrowser(this.platformId) || !this.esAdminOSupervisor()) {
      this.router.navigate(['/ventas']);
      return;
    }

    const saved = this.getPantallaPosGuardada();
    const posUrl = window.location.protocol === 'file:'
      ? `${window.location.href.split('?')[0].split('#')[0]}?pos=1`
      : `${window.location.origin}/ventas?ventana=1`;

    // En Electron Desktop, abrir ventana independiente de POS en el monitor seleccionado
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.openPosWindow) {
      electronAPI.openPosWindow({
        displayId: saved?.id || '',
        url: window.location.protocol === 'file:' ? '' : posUrl
      }).catch(() => {
        this.router.navigate(['/ventas']);
      });
      return;
    }

    const left = saved ? saved.x : 0;
    const top = saved ? saved.y : 0;
    const width = saved ? saved.width : (window.screen?.width || window.screen?.availWidth || 1280);
    const height = saved ? saved.height : (window.screen?.height || window.screen?.availHeight || 800);

    const features = [
      'popup=yes',
      'fullscreen=yes',
      `width=${width}`,
      `height=${height}`,
      `left=${left}`,
      `top=${top}`,
      'menubar=no',
      'toolbar=no',
      'location=no',
      'status=no',
      'resizable=yes',
      'scrollbars=yes'
    ].join(',');

    const win = window.open(posUrl, 'pcx_pos_window', features);
    if (win) {
      win.focus();
      try {
        win.moveTo(left, top);
        win.resizeTo(width, height);
      } catch {}
    } else {
      this.router.navigate(['/ventas']);
    }
  }

  async detectarPantallas(): Promise<{
    ok: boolean;
    pantallas: PantallaConectada[];
    source: 'electron' | 'web' | 'none';
    message?: string;
  }> {
    if (!isPlatformBrowser(this.platformId)) {
      return { ok: false, pantallas: [], source: 'none' };
    }

    // 1. Electron Desktop (nativo, sin permisos extra)
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.getDisplays) {
      try {
        const list = await electronAPI.getDisplays();
        const pantallas: PantallaConectada[] = (Array.isArray(list) ? list : []).map((d: any, idx: number) => ({
          id: String(d.id),
          label: String(d.label || `Monitor ${idx + 1}`),
          isPrimary: Boolean(d.isPrimary),
          x: Number(d.x) || 0,
          y: Number(d.y) || 0,
          width: Number(d.width) || 1280,
          height: Number(d.height) || 800
        }));
        return { ok: true, pantallas, source: 'electron' };
      } catch (err: any) {
        return { ok: false, pantallas: [], source: 'electron', message: err?.message || 'No se pudieron consultar los monitores.' };
      }
    }

    // 2. Navegador Web (Chrome / Edge — Window Management API)
    if (typeof (window as any).getScreenDetails === 'function') {
      try {
        const details = await (window as any).getScreenDetails();
        const screens = Array.isArray(details?.screens) ? details.screens : [];
        const pantallas: PantallaConectada[] = screens.map((s: any, idx: number) => {
          const w = Number(s.width || s.availWidth || 1280);
          const h = Number(s.height || s.availHeight || 800);
          const x = Number(s.left ?? s.availLeft ?? 0);
          const y = Number(s.top ?? s.availTop ?? 0);
          const rawLabel = s.label && String(s.label).trim() ? String(s.label).trim() : `Monitor ${idx + 1}`;
          return {
            id: `web-${idx}-${x}-${y}-${w}x${h}`,
            label: `${rawLabel} (${w}×${h})`,
            isPrimary: Boolean(s.isPrimary),
            x,
            y,
            width: w,
            height: h
          };
        });
        return { ok: true, pantallas, source: 'web' };
      } catch {
        return {
          ok: false,
          pantallas: [],
          source: 'web',
          message: 'El navegador bloqueó el permiso de "Administración de ventanas". Permítelo en el ícono del candado junto a la URL para detectar tus pantallas.'
        };
      }
    }

    return {
      ok: false,
      pantallas: [],
      source: 'none',
      message: 'Este navegador no soporta detección de múltiples monitores (usa Chrome, Edge o la app de escritorio POSComandex).'
    };
  }

  abrirVentanaKiosco(): void {
    if (!isPlatformBrowser(this.platformId) || !this.terminalAutorizadaSubject.value) return;

    const saved = this.getPantallaGuardada();
    const kioscoUrl = window.location.protocol === 'file:'
      ? `${window.location.href.split('?')[0].split('#')[0]}?kiosco=1`
      : `${window.location.origin}/checador`;

    // En Electron Desktop, abrir vía IPC directamente en el monitor elegido en pantalla completa real
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.openKioscoWindow) {
      electronAPI.openKioscoWindow({
        displayId: saved?.id || '',
        url: window.location.protocol === 'file:' ? '' : kioscoUrl
      }).catch(() => {
        this.router.navigate(['/checador']);
      });
      return;
    }

    const left = saved ? saved.x : 0;
    const top = saved ? saved.y : 0;
    const width = saved ? saved.width : (window.screen?.width || window.screen?.availWidth || 1280);
    const height = saved ? saved.height : (window.screen?.height || window.screen?.availHeight || 800);

    const features = [
      'popup=yes',
      'fullscreen=yes',
      `width=${width}`,
      `height=${height}`,
      `left=${left}`,
      `top=${top}`,
      'menubar=no',
      'toolbar=no',
      'location=no',
      'status=no',
      'resizable=yes',
      'scrollbars=yes'
    ].join(',');

    const win = window.open(kioscoUrl, 'pcx_checador_kiosco', features);
    if (win) {
      win.focus();
      try {
        win.moveTo(left, top);
        win.resizeTo(width, height);
      } catch {}
    } else {
      // Fallback si el navegador bloqueó ventanas emergentes
      this.router.navigate(['/checador']);
    }
  }

  notificarActualizacion(): void {
    this.asistenciaActualizadaSubject.next();
  }

  /**
   * Valida con el servidor si el token guardado en este navegador corresponde a un equipo autorizado.
   * Si no hay token local, no hace petición HTTP y marca no autorizado.
   * Si el equipo fue revocado por el Admin, limpia el token local automáticamente.
   */
  verificarTerminalLocal(): Observable<any> {
    const token = this.getTerminalToken();
    if (!token) {
      this.terminalAutorizadaSubject.next(null);
      return of({ success: true, autorizado: false, terminal: null });
    }

    return this.http.get(`${this.apiUrl}asistencia/kiosco/validar`, {
      headers: this.getKioscoHeaders()
    }).pipe(
      tap((res: any) => {
        if (res && res.success && res.autorizado && res.terminal) {
          this.terminalAutorizadaSubject.next(res.terminal as TerminalKioscoInfo);
        } else {
          this.clearTerminalToken();
        }
      }),
      catchError(() => {
        this.terminalAutorizadaSubject.next(null);
        return of({ success: false, autorizado: false, terminal: null });
      })
    );
  }

  // ===== Kiosco público (asegurado por X-Checador-Token) =====

  kioscoEmpleados(): Observable<any> {
    return this.http.get(`${this.apiUrl}asistencia/kiosco/empleados`, {
      headers: this.getKioscoHeaders()
    });
  }

  kioscoChecar(payload: {
    idUser: number;
    clave: string;
    accion: AccionAsistencia;
    notas?: string;
  }): Observable<any> {
    return this.http.post(`${this.apiUrl}asistencia/kiosco/checar`, payload, {
      headers: this.getKioscoHeaders()
    }).pipe(
      tap((res: any) => {
        if (res && res.success) {
          if (isPlatformBrowser(this.platformId)) {
            localStorage.setItem('pcx_asistencia_ping', String(Date.now()));
          }
          this.notificarActualizacion();
        }
      })
    );
  }

  // ===== Gestión de Equipos Autorizados (Admin / Supervisor) =====

  listarTerminales(idSucursal?: number | null): Observable<any> {
    let params = new HttpParams();
    if (idSucursal && idSucursal > 0) params = params.set('idSucursal', String(idSucursal));
    return this.http.get(`${this.apiUrl}asistencia/terminales`, {
      headers: this.getAuthHeaders(true),
      params
    });
  }

  autorizarEsteEquipo(nombre: string, idSucursal: number): Observable<any> {
    return this.http.post(
      `${this.apiUrl}asistencia/terminales`,
      { nombre, idSucursal },
      { headers: this.getAuthHeaders() }
    ).pipe(
      tap((res: any) => {
        if (res && res.success && res.token && res.data) {
          this.setTerminalToken(res.token);
          this.terminalAutorizadaSubject.next({
            id: Number(res.data.id),
            nombre: res.data.nombre,
            idSucursal: Number(res.data.idSucursal),
            sucursal: res.data.sucursal?.nombre || ''
          });
        }
      })
    );
  }

  revocarTerminal(id: number, esEsteEquipo: boolean = false): Observable<any> {
    return this.http.delete(`${this.apiUrl}asistencia/terminales/${id}`, {
      headers: this.getAuthHeaders()
    }).pipe(
      tap((res: any) => {
        if (res && res.success && esEsteEquipo) {
          this.clearTerminalToken();
        }
      })
    );
  }

  // ===== Panel de Control de Asistencia (Admin / Supervisor / Contador) =====

  empleadosChecador(idSucursal?: number | null): Observable<any> {
    let params = new HttpParams();
    if (idSucursal && idSucursal > 0) params = params.set('idSucursal', String(idSucursal));
    return this.http.get(`${this.apiUrl}asistencia/empleados`, {
      headers: this.getAuthHeaders(),
      params
    });
  }

  checarKiosco(payload: {
    idUser: number;
    clave: string;
    accion: AccionAsistencia;
    idSucursal?: number | null;
    notas?: string;
  }): Observable<any> {
    return this.http.post(`${this.apiUrl}asistencia/checar`, payload, {
      headers: this.getAuthHeaders()
    });
  }

  hoy(idSucursal?: number | null): Observable<any> {
    let params = new HttpParams();
    if (idSucursal && idSucursal > 0) params = params.set('idSucursal', String(idSucursal));
    return this.http.get(`${this.apiUrl}asistencia/hoy`, {
      headers: this.getAuthHeaders(),
      params
    });
  }

  historial(filtros: {
    idSucursal?: number;
    fecha_inicio?: string;
    fecha_fin?: string;
    idUser?: number;
    estatus?: string;
  } = {}): Observable<any> {
    let params = new HttpParams();
    Object.entries(filtros).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '' && String(v) !== '0') {
        params = params.set(k, String(v));
      }
    });
    return this.http.get(`${this.apiUrl}asistencia/historial`, {
      headers: this.getAuthHeaders(),
      params
    });
  }

  resumenNomina(filtros: {
    idSucursal?: number;
    fecha_inicio?: string;
    fecha_fin?: string;
  } = {}): Observable<any> {
    let params = new HttpParams();
    Object.entries(filtros).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '' && String(v) !== '0') {
        params = params.set(k, String(v));
      }
    });
    return this.http.get(`${this.apiUrl}asistencia/resumen`, {
      headers: this.getAuthHeaders(),
      params
    });
  }

  actualizarTurno(id: number, payload: {
    hora_entrada: string;
    hora_salida?: string | null;
    minutos_descanso?: number;
    notas?: string;
  }): Observable<any> {
    return this.http.put(`${this.apiUrl}asistencia/${id}`, payload, {
      headers: this.getAuthHeaders()
    });
  }

  cancelarTurno(id: number, motivo: string): Observable<any> {
    return this.http.post(`${this.apiUrl}asistencia/${id}/cancelar`, { motivo }, {
      headers: this.getAuthHeaders()
    });
  }
}
