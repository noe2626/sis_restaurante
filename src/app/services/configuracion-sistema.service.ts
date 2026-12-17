import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';

export interface ConfiguracionSistema {
  id?: number;
  nombre_negocio: string;
  subtitulo_login: string;
  logo: string | null;
  logo_url_resuelta?: string | null;
  rfc: string | null;
  ticket_mensaje_pie: string | null;
  ticket_mostrar_logo: boolean;
  ancho_ticket_px: number;
  minutos_aviso_reservacion: number;
  intervalo_sync_segundos: number;
  facturacion_habilitada?: boolean;
  facturacion_ambiente?: string;
}

const DEFAULT_CONFIG: ConfiguracionSistema = {
  nombre_negocio: 'Mi Restaurante',
  subtitulo_login: 'PUNTO DE VENTA',
  logo: null,
  logo_url_resuelta: null,
  rfc: null,
  ticket_mensaje_pie: '¡Gracias por su preferencia!\nVuelve pronto',
  ticket_mostrar_logo: true,
  ancho_ticket_px: 170,
  minutos_aviso_reservacion: 60,
  intervalo_sync_segundos: 30,
  facturacion_habilitada: false,
  facturacion_ambiente: 'sandbox'
};

const STORAGE_KEY = 'app_config_sistema';

@Injectable({
  providedIn: 'root'
})
export class ConfiguracionSistemaService {
  private apiUrl = environment.urlApi;
  private configSubject: BehaviorSubject<ConfiguracionSistema>;
  public config$: Observable<ConfiguracionSistema>;

  constructor(
    private http: HttpClient,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    const initial = this.leerCacheLocal();
    this.configSubject = new BehaviorSubject<ConfiguracionSistema>(initial);
    this.config$ = this.configSubject.asObservable();
    this.aplicarBrandingDocumento(initial);
  }

  getConfigSync(): ConfiguracionSistema {
    return this.configSubject.value;
  }

  resolveLogoUrl(logo: string | null | undefined): string | null {
    if (!logo) return null;
    const trimmed = logo.trim();
    if (!trimmed) return null;

    if (/^data:image\//i.test(trimmed)) {
      return trimmed;
    }

    if (/^https?:\/\//i.test(trimmed)) {
      const driveId = this.extraerGoogleDriveId(trimmed);
      if (driveId) {
        return `https://drive.google.com/thumbnail?id=${driveId}&sz=w600`;
      }
      return trimmed;
    }

    const baseUrl = this.apiUrl.replace(/\/api\/?$/, '/');
    return baseUrl + trimmed.replace(/^\/+/, '');
  }

  private extraerGoogleDriveId(url: string): string | null {
    if (!/drive\.google\.com/i.test(url)) return null;
    const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/i);
    if (fileMatch && fileMatch[1]) return fileMatch[1];
    try {
      const parsed = new URL(url);
      const idParam = parsed.searchParams.get('id');
      if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) return idParam;
    } catch {
      return null;
    }
    return null;
  }

  cargarConfiguracion(): Observable<any> {
    return this.http.get(`${this.apiUrl}configuracion-sistema`).pipe(
      tap((res: any) => {
        if (res && res.success && res.data) {
          this.actualizarEstado(res.data);
        }
      })
    );
  }

  guardarConfiguracion(datos: any, archivoLogo?: File | null): Observable<any> {
    const token = isPlatformBrowser(this.platformId) ? (localStorage.getItem('userToken') || '') : '';
    const headers = new HttpHeaders().set('Authorization', `Bearer ${token}`);

    const formData = new FormData();
    formData.append('nombre_negocio', datos.nombre_negocio ?? 'Mi Restaurante');
    formData.append('subtitulo_login', datos.subtitulo_login ?? 'PUNTO DE VENTA');
    formData.append('rfc', datos.rfc ?? '');
    formData.append('ticket_mensaje_pie', datos.ticket_mensaje_pie ?? '');
    formData.append('ticket_mostrar_logo', datos.ticket_mostrar_logo ? '1' : '0');
    formData.append('ancho_ticket_px', String(datos.ancho_ticket_px || 170));
    formData.append('minutos_aviso_reservacion', String(datos.minutos_aviso_reservacion || 60));
    formData.append('intervalo_sync_segundos', String(datos.intervalo_sync_segundos || 30));

    if (datos.logo_tipo) {
      formData.append('logo_tipo', datos.logo_tipo);
    }
    if (datos.logo_tipo === 'url') {
      formData.append('logo_url', datos.logo_url ?? '');
    }
    if (datos.logo_tipo === 'servidor' && archivoLogo) {
      formData.append('logo_archivo', archivoLogo, archivoLogo.name);
    }

    return this.http.post(`${this.apiUrl}configuracion-sistema`, formData, { headers }).pipe(
      tap((res: any) => {
        if (res && res.success && res.data) {
          this.actualizarEstado(res.data);
        }
      })
    );
  }

  private normalizar(raw: any): ConfiguracionSistema {
    const logoRaw = raw?.logo || null;
    return {
      id: raw?.id ?? 1,
      nombre_negocio: (raw?.nombre_negocio || DEFAULT_CONFIG.nombre_negocio).trim(),
      subtitulo_login: (raw?.subtitulo_login || DEFAULT_CONFIG.subtitulo_login).trim(),
      logo: logoRaw,
      logo_url_resuelta: this.resolveLogoUrl(logoRaw),
      rfc: raw?.rfc || null,
      ticket_mensaje_pie: raw?.ticket_mensaje_pie ?? DEFAULT_CONFIG.ticket_mensaje_pie,
      ticket_mostrar_logo: raw?.ticket_mostrar_logo !== undefined ? Boolean(raw.ticket_mostrar_logo) : true,
      ancho_ticket_px: Number(raw?.ancho_ticket_px) || 170,
      minutos_aviso_reservacion: Number(raw?.minutos_aviso_reservacion) || 60,
      intervalo_sync_segundos: Number(raw?.intervalo_sync_segundos) || 30,
      facturacion_habilitada: Boolean(raw?.facturacion_habilitada),
      facturacion_ambiente: raw?.facturacion_ambiente || 'sandbox'
    };
  }

  private actualizarEstado(raw: any): void {
    const normalizada = this.normalizar(raw);
    this.configSubject.next(normalizada);
    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizada));
      } catch {}
    }
    this.aplicarBrandingDocumento(normalizada);
  }

  private leerCacheLocal(): ConfiguracionSistema {
    if (!isPlatformBrowser(this.platformId)) {
      return { ...DEFAULT_CONFIG };
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return this.normalizar(JSON.parse(saved));
      }
    } catch {}
    return { ...DEFAULT_CONFIG };
  }

  private aplicarBrandingDocumento(cfg: ConfiguracionSistema): void {
    if (!isPlatformBrowser(this.platformId) || typeof document === 'undefined') return;
    if (cfg.nombre_negocio) {
      document.title = cfg.nombre_negocio;
    }
    if (cfg.logo_url_resuelta) {
      let link = document.querySelector("link[rel*='icon']") as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = cfg.logo_url_resuelta;
    }
  }
}
