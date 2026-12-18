import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Inject, Injectable, NgZone, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import CryptoJS from 'crypto-js';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class BloqueoPantallaService {
  private apiUrl = environment.urlApi;
  private readonly SESSION_LOCK_KEY = 'pcx_pantalla_bloqueada';
  private readonly IDLE_MINUTES_KEY = 'pcx_bloqueo_inactividad_min';

  private bloqueadoSubject = new BehaviorSubject<boolean>(false);
  public bloqueado$ = this.bloqueadoSubject.asObservable();

  private inicializado = false;
  private idleTimer: any = null;
  private lastActivityMs = 0;

  private activityHandler = () => {
    const now = Date.now();
    if (now - this.lastActivityMs < 2000) return;
    this.lastActivityMs = now;
    if (!this.bloqueadoSubject.value) {
      this.programarTemporizadorInactividad();
    }
  };

  private keydownShortcutHandler = (ev: KeyboardEvent) => {
    // Atajo rápido Alt + L para bloquear pantalla (solo Admin y Supervisor)
    if (ev.altKey && !ev.ctrlKey && !ev.metaKey && ev.key.toLowerCase() === 'l') {
      if (this.puedeBloquear() && !this.bloqueadoSubject.value) {
        ev.preventDefault();
        this.ngZone.run(() => this.bloquear());
      }
    }
  };

  constructor(
    private http: HttpClient,
    private router: Router,
    private ngZone: NgZone,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  obtenerRoleId(): number {
    if (!isPlatformBrowser(this.platformId)) return 0;
    try {
      const enc = localStorage.getItem('idTipo') || '';
      if (!enc) return 0;
      return parseInt(CryptoJS.AES.decrypt(enc, environment.secretKey).toString(CryptoJS.enc.Utf8), 10) || 0;
    } catch {
      return 0;
    }
  }

  puedeBloquear(): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    const token = localStorage.getItem('userToken') || '';
    if (!token) return false;
    const roleId = this.obtenerRoleId();
    if (roleId !== 1 && roleId !== 2) return false;

    const path = (window.location.pathname || '').toLowerCase();
    if (path.endsWith('/login') || path.includes('/checador')) return false;
    return true;
  }

  estaBloqueado(): boolean {
    return this.bloqueadoSubject.value;
  }

  getMinutosInactividad(): number {
    if (!isPlatformBrowser(this.platformId)) return 0;
    const raw = parseInt(localStorage.getItem(this.IDLE_MINUTES_KEY) || '0', 10);
    return isNaN(raw) || raw < 0 ? 0 : raw;
  }

  setMinutosInactividad(minutos: number): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const val = Math.max(0, Math.floor(Number(minutos) || 0));
    localStorage.setItem(this.IDLE_MINUTES_KEY, String(val));
    this.programarTemporizadorInactividad();
  }

  inicializar(): void {
    if (!isPlatformBrowser(this.platformId) || this.inicializado) return;
    this.inicializado = true;

    // Restaurar bloqueo tras recarga (F5) si la pestaña quedó bloqueada
    if (sessionStorage.getItem(this.SESSION_LOCK_KEY) === '1' && this.puedeBloquear()) {
      this.bloqueadoSubject.next(true);
    } else {
      sessionStorage.removeItem(this.SESSION_LOCK_KEY);
      this.bloqueadoSubject.next(false);
    }

    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('mousemove', this.activityHandler, { passive: true });
      window.addEventListener('mousedown', this.activityHandler, { passive: true });
      window.addEventListener('keydown', this.activityHandler, { passive: true });
      window.addEventListener('touchstart', this.activityHandler, { passive: true });
      window.addEventListener('keydown', this.keydownShortcutHandler);
    });

    this.programarTemporizadorInactividad();
  }

  programarTemporizadorInactividad(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (!isPlatformBrowser(this.platformId)) return;

    const mins = this.getMinutosInactividad();
    if (mins <= 0 || this.bloqueadoSubject.value) return;

    this.ngZone.runOutsideAngular(() => {
      this.idleTimer = setTimeout(() => {
        if (this.puedeBloquear() && !this.bloqueadoSubject.value) {
          this.ngZone.run(() => this.bloquear());
        }
      }, mins * 60 * 1000);
    });
  }

  bloquear(): void {
    if (!this.puedeBloquear()) return;
    if (isPlatformBrowser(this.platformId)) {
      sessionStorage.setItem(this.SESSION_LOCK_KEY, '1');
    }
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    this.bloqueadoSubject.next(true);
  }

  limpiarBloqueo(): void {
    if (isPlatformBrowser(this.platformId)) {
      sessionStorage.removeItem(this.SESSION_LOCK_KEY);
    }
    this.bloqueadoSubject.next(false);
    this.programarTemporizadorInactividad();
  }

  desbloquearConClave(clave: string): Observable<any> {
    const token = isPlatformBrowser(this.platformId) ? (localStorage.getItem('userToken') || '') : '';
    const headers = new HttpHeaders().set('Authorization', `Bearer ${token}`);

    return this.http.post(
      `${this.apiUrl}desbloquear-pantalla`,
      { clave },
      { headers }
    ).pipe(
      tap((res: any) => {
        if (res && res.success) {
          this.limpiarBloqueo();
        }
      })
    );
  }
}
