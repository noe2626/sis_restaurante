import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NavigationStart, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { filter } from 'rxjs/operators';

export type TipoNotificacionPantalla = 'nueva_comanda' | 'comanda_lista';

export interface NuevaNotificacionPantalla {
  tipo: TipoNotificacionPantalla;
  titulo: string;
  subtitulo: string;
  detalle?: string;
  badge?: string;
  accionLabel?: string;
  duracionMs?: number;
  reproducirAlerta?: boolean;
  onClick?: () => void;
}

export interface NotificacionPantalla extends NuevaNotificacionPantalla {
  id: number;
  creadaEn: Date;
  duracionMs: number;
}

@Injectable({
  providedIn: 'root'
})
export class NotificacionesPantallaService {
  private readonly STORAGE_KEY_SONIDO = 'pcx_alertas_sonido';
  private readonly MAX_VISIBLES = 4;

  private seqId = 1;
  private timers = new Map<number, any>();
  private audioCtx: AudioContext | null = null;
  private audioDesbloqueado = false;

  private notificacionesSubject = new BehaviorSubject<NotificacionPantalla[]>([]);
  notificaciones$ = this.notificacionesSubject.asObservable();

  private sonidoActivoSubject = new BehaviorSubject<boolean>(true);
  sonidoActivo$ = this.sonidoActivoSubject.asObservable();

  constructor(
    @Inject(PLATFORM_ID) private platformId: Object,
    private router: Router
  ) {
    if (isPlatformBrowser(this.platformId)) {
      const guardado = localStorage.getItem(this.STORAGE_KEY_SONIDO);
      this.sonidoActivoSubject.next(guardado !== '0');
      this.registrarDesbloqueoAudio();

      // Limpiar notificaciones de la pantalla anterior al navegar a otra ruta
      this.router.events
        .pipe(filter((e) => e instanceof NavigationStart))
        .subscribe(() => this.limpiarTodas());
    }
  }

  get sonidoActivo(): boolean {
    return this.sonidoActivoSubject.value;
  }

  toggleSonido(): boolean {
    const nuevoEstado = !this.sonidoActivoSubject.value;
    this.sonidoActivoSubject.next(nuevoEstado);
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem(this.STORAGE_KEY_SONIDO, nuevoEstado ? '1' : '0');
      if (nuevoEstado) {
        this.desbloquearAudio();
        this.reproducirTono('comanda_lista', false);
      }
    }
    return nuevoEstado;
  }

  notificar(item: NuevaNotificacionPantalla): void {
    if (!isPlatformBrowser(this.platformId)) return;

    const duracionMs = item.duracionMs ?? 9000;
    const notif: NotificacionPantalla = {
      ...item,
      id: this.seqId++,
      creadaEn: new Date(),
      duracionMs
    };

    const actuales = [notif, ...this.notificacionesSubject.value];
    const recortadas = actuales.slice(0, this.MAX_VISIBLES);
    const descartadas = actuales.slice(this.MAX_VISIBLES);
    descartadas.forEach((d) => this.limpiarTimer(d.id));

    this.notificacionesSubject.next(recortadas);

    const timer = setTimeout(() => {
      this.cerrar(notif.id);
    }, duracionMs);
    this.timers.set(notif.id, timer);

    if (item.reproducirAlerta !== false) {
      this.reproducirAlerta(item.tipo);
    }
  }

  notificarLote(items: NuevaNotificacionPantalla[]): void {
    if (!isPlatformBrowser(this.platformId) || !items || items.length === 0) return;

    this.reproducirAlerta(items[0].tipo);

    if (items.length <= 3) {
      // Insertar en orden para que el primero quede arriba
      for (let i = items.length - 1; i >= 0; i--) {
        this.notificar({ ...items[i], reproducirAlerta: false });
      }
      return;
    }

    const restantes = items.length - 2;
    const esNueva = items[0].tipo === 'nueva_comanda';
    this.notificar({
      tipo: items[0].tipo,
      titulo: esNueva ? `+${restantes} comandas nuevas más` : `+${restantes} pedidos listos más`,
      subtitulo: esNueva
        ? 'Revisa el monitor de preparación'
        : 'Revisa las cuentas o pedidos listos',
      accionLabel: items[0].accionLabel,
      onClick: items[0].onClick,
      reproducirAlerta: false
    });
    this.notificar({ ...items[1], reproducirAlerta: false });
    this.notificar({ ...items[0], reproducirAlerta: false });
  }

  cerrar(id: number): void {
    this.limpiarTimer(id);
    const filtradas = this.notificacionesSubject.value.filter((n) => n.id !== id);
    this.notificacionesSubject.next(filtradas);
  }

  limpiarTodas(): void {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    if (this.notificacionesSubject.value.length > 0) {
      this.notificacionesSubject.next([]);
    }
  }

  private limpiarTimer(id: number): void {
    const t = this.timers.get(id);
    if (t) {
      clearTimeout(t);
      this.timers.delete(id);
    }
  }

  private registrarDesbloqueoAudio(): void {
    if (typeof window === 'undefined') return;
    const handler = () => {
      this.desbloquearAudio();
      if (this.audioDesbloqueado) {
        window.removeEventListener('pointerdown', handler);
        window.removeEventListener('keydown', handler);
      }
    };
    window.addEventListener('pointerdown', handler, { passive: true });
    window.addEventListener('keydown', handler, { passive: true });
  }

  private desbloquearAudio(): void {
    try {
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      if (!this.audioCtx) {
        this.audioCtx = new Ctx();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      if (this.audioCtx && this.audioCtx.state === 'running') {
        this.audioDesbloqueado = true;
      }
    } catch {
      // Ignorar si el navegador no soporta Web Audio API
    }
  }

  private reproducirAlerta(tipo: TipoNotificacionPantalla): void {
    this.reproducirTono(tipo, true);
  }

  private reproducirTono(tipo: TipoNotificacionPantalla, conVibracion: boolean): void {
    if (!isPlatformBrowser(this.platformId)) return;

    if (conVibracion) {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(tipo === 'nueva_comanda' ? [180, 80, 180] : [130, 70, 200]);
        }
      } catch {
        // iOS Safari u otros navegadores sin soporte de vibración
      }
    }

    if (!this.sonidoActivoSubject.value) return;

    try {
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      if (!this.audioCtx) {
        this.audioCtx = new Ctx();
      }
      const ctx = this.audioCtx;
      if (!ctx) return;

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      if (tipo === 'nueva_comanda') {
        // Timbre claro de cocina (2 golpes ascendentes con armónico tipo campana)
        this.tocarNota(ctx, 880, now, 0.22, 0.18, 'triangle');
        this.tocarNota(ctx, 1318.5, now + 0.02, 0.24, 0.12, 'sine');
        this.tocarNota(ctx, 1174.66, now + 0.20, 0.34, 0.20, 'triangle');
        this.tocarNota(ctx, 1760, now + 0.21, 0.34, 0.11, 'sine');
      } else {
        // Doble tono amable de pedido listo (E5 -> A5 -> C#6)
        this.tocarNota(ctx, 659.25, now, 0.16, 0.14, 'sine');
        this.tocarNota(ctx, 880, now + 0.13, 0.18, 0.16, 'sine');
        this.tocarNota(ctx, 1108.73, now + 0.26, 0.34, 0.16, 'triangle');
      }
    } catch {
      // Fallar silenciosamente si el navegador bloquea autoplay antes de interacción
    }
  }

  private tocarNota(
    ctx: AudioContext,
    frecuencia: number,
    inicio: number,
    duracion: number,
    volumen: number,
    tipoOnda: OscillatorType
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = tipoOnda;
    osc.frequency.setValueAtTime(frecuencia, inicio);

    gain.gain.setValueAtTime(0.0001, inicio);
    gain.gain.exponentialRampToValueAtTime(volumen, inicio + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(inicio);
    osc.stop(inicio + duracion + 0.02);
  }
}
