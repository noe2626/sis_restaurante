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
          navigator.vibrate(
            tipo === 'nueva_comanda'
              ? [260, 100, 260, 140, 320]
              : [220, 90, 260, 120, 260]
          );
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

      const emitir = () => {
        // Compresor/limitador para maximizar volumen en bocinas de tablet/celular sin distorsión
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-12, ctx.currentTime);
        compressor.knee.setValueAtTime(10, ctx.currentTime);
        compressor.ratio.setValueAtTime(8, ctx.currentTime);
        compressor.attack.setValueAtTime(0.003, ctx.currentTime);
        compressor.release.setValueAtTime(0.15, ctx.currentTime);

        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(1.15, ctx.currentTime);
        compressor.connect(masterGain);
        masterGain.connect(ctx.destination);

        const now = ctx.currentTime + 0.02;
        if (tipo === 'nueva_comanda') {
          // Timbre fuerte y claro de cocina (~2.0 s, 2 repeticiones audibles en ambiente ruidoso)
          const offsets = [0, 0.85];
          for (const off of offsets) {
            this.tocarNota(ctx, compressor, 987.77, now + off, 0.28, 0.72, 'triangle', 0.45);       // B5
            this.tocarNota(ctx, compressor, 1479.98, now + off + 0.01, 0.30, 0.42, 'sine', 0.40);  // F#6
            this.tocarNota(ctx, compressor, 1318.51, now + off + 0.25, 0.48, 0.82, 'triangle', 0.50); // E6
            this.tocarNota(ctx, compressor, 1975.53, now + off + 0.26, 0.50, 0.45, 'sine', 0.45);     // B6
          }
        } else {
          // Doble melodía clara y fuerte de pedido preparado/listo (~1.85 s)
          const offsets = [0, 0.82];
          for (const off of offsets) {
            this.tocarNota(ctx, compressor, 783.99, now + off, 0.22, 0.65, 'triangle', 0.40);       // G5
            this.tocarNota(ctx, compressor, 1046.50, now + off + 0.18, 0.24, 0.72, 'triangle', 0.42); // C6
            this.tocarNota(ctx, compressor, 1318.51, now + off + 0.36, 0.46, 0.80, 'triangle', 0.50); // E6
            this.tocarNota(ctx, compressor, 1567.98, now + off + 0.37, 0.46, 0.42, 'sine', 0.45);     // G6
          }
        }
      };

      if (ctx.state === 'suspended') {
        ctx.resume().then(emitir).catch(() => {});
      } else {
        emitir();
      }
    } catch {
      // Fallar silenciosamente si el navegador bloquea autoplay antes de interacción
    }
  }

  private tocarNota(
    ctx: AudioContext,
    destino: AudioNode,
    frecuencia: number,
    inicio: number,
    duracion: number,
    volumen: number,
    tipoOnda: OscillatorType,
    sustainRatio: number = 0.4
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = tipoOnda;
    osc.frequency.setValueAtTime(frecuencia, inicio);

    const ataqueFin = inicio + 0.015;
    const sustainFin = Math.max(ataqueFin + 0.02, inicio + duracion * sustainRatio);

    gain.gain.setValueAtTime(0.0001, inicio);
    gain.gain.linearRampToValueAtTime(volumen, ataqueFin);
    gain.gain.setValueAtTime(volumen * 0.92, sustainFin);
    gain.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion);

    osc.connect(gain);
    gain.connect(destino);

    osc.start(inicio);
    osc.stop(inicio + duracion + 0.03);
  }
}
