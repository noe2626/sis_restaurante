import { HttpClient, HttpHeaders, HttpResponse } from '@angular/common/http';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface RespaldoSeguridadItem {
  nombre: string;
  tamano_mb: number;
  tamano_kb: number;
  fecha: string;
}

export interface RespaldoMovimientoItem {
  id: number;
  accion: string;
  referencia: string;
  valores: string | null;
  usuario: string;
  fecha: string;
}

export interface RespaldoInfo {
  db_name: string;
  tablas_count: number;
  tamano_bd_bytes: number;
  tamano_bd_mb: number;
  uploads_count: number;
  uploads_bytes: number;
  uploads_mb: number;
  zip_disponible: boolean;
  max_upload_mb: number;
  respaldos_previos: RespaldoSeguridadItem[];
  ultimos_movimientos: RespaldoMovimientoItem[];
}

export interface AcercaDeBackendInfo {
  sistema: {
    nombre: string;
    php_version: string;
    laravel_version: string;
    db_engine: string;
    db_name: string;
    so_servidor: string;
  };
  estadisticas: {
    tablas_count: number;
    sucursales_count: number;
    usuarios_activos: number;
    productos_count: number;
    ventas_count: number;
  };
  almacenamiento: {
    bd_bytes: number;
    bd_mb: number;
    uploads_count: number;
    uploads_bytes: number;
    uploads_mb: number;
    respaldos_count: number;
    respaldos_bytes: number;
    respaldos_mb: number;
    logs_bytes: number;
    logs_mb: number;
    total_datos_bytes: number;
    total_datos_mb: number;
  };
}

export interface AcercaDeDesktopInfo {
  appVersion: string;
  electronVersion: string;
  nodeVersion: string;
  platform: string;
  mode: 'servidor' | 'cliente' | 'cliente_web' | null;
  apiUrl: string;
  apiPort: number;
  localIps: string[];
  dataPath: string;
  isPackaged: boolean;
  storage: {
    datosBytes: number;
    datosMb: number;
    instalacionBytes: number;
    instalacionMb: number;
    totalBytes: number;
    totalMb: number;
  };
  licencia: {
    requiereLicencia: boolean;
    valid: boolean;
    machineId: string;
    reason: string | null;
    payload: {
      cli?: string;
      exp?: string | null;
      iat?: string;
      plan?: string;
    } | null;
    activatedAt: string | null;
    esPerpetua: boolean;
    diasRestantes: number | null;
  };
}

@Injectable({
  providedIn: 'root'
})
export class RespaldosService {
  private apiUrl = environment.urlApi;

  constructor(
    private http: HttpClient,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  private getAuthHeaders(): HttpHeaders {
    const token = isPlatformBrowser(this.platformId) ? (localStorage.getItem('userToken') || '') : '';
    return new HttpHeaders().set('Authorization', `Bearer ${token}`);
  }

  private getIdSucursalActual(): string {
    if (!isPlatformBrowser(this.platformId)) return '';
    return localStorage.getItem('idSucursal') || '';
  }

  obtenerInfo(): Observable<{ success: boolean; data: RespaldoInfo; message?: string }> {
    return this.http.get<{ success: boolean; data: RespaldoInfo; message?: string }>(
      `${this.apiUrl}respaldos/info`,
      { headers: this.getAuthHeaders() }
    );
  }

  obtenerAcercaDe(): Observable<{ success: boolean; data: AcercaDeBackendInfo; message?: string }> {
    return this.http.get<{ success: boolean; data: AcercaDeBackendInfo; message?: string }>(
      `${this.apiUrl}sistema/acerca-de`,
      { headers: this.getAuthHeaders() }
    );
  }

  exportar(formato: 'zip' | 'sql'): Observable<HttpResponse<Blob>> {
    const idSuc = this.getIdSucursalActual();
    const qs = idSuc ? `?formato=${formato}&idSucursal=${encodeURIComponent(idSuc)}` : `?formato=${formato}`;
    return this.http.get(`${this.apiUrl}respaldos/exportar${qs}`, {
      headers: this.getAuthHeaders(),
      responseType: 'blob',
      observe: 'response'
    });
  }

  descargarSeguridad(archivo: string): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.apiUrl}respaldos/seguridad/${encodeURIComponent(archivo)}`, {
      headers: this.getAuthHeaders(),
      responseType: 'blob',
      observe: 'response'
    });
  }

  importar(archivo: File, password: string): Observable<any> {
    const formData = new FormData();
    formData.append('archivo', archivo, archivo.name);
    formData.append('password', password);
    const idSuc = this.getIdSucursalActual();
    if (idSuc) {
      formData.append('idSucursal', idSuc);
    }

    return this.http.post(`${this.apiUrl}respaldos/importar`, formData, {
      headers: this.getAuthHeaders()
    });
  }

  extraerNombreArchivo(res: HttpResponse<Blob>, fallback: string): string {
    const cd = res.headers.get('Content-Disposition') || res.headers.get('content-disposition') || '';
    const matchUtf8 = cd.match(/filename\*=UTF-8''([^;]+)/i);
    if (matchUtf8 && matchUtf8[1]) {
      try {
        return decodeURIComponent(matchUtf8[1].trim());
      } catch {
        return matchUtf8[1].trim();
      }
    }
    const matchPlain = cd.match(/filename="?([^"]+)"?/i);
    if (matchPlain && matchPlain[1]) {
      return matchPlain[1].trim();
    }
    return fallback;
  }

  dispararDescargaBlob(blob: Blob, filename: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => window.URL.revokeObjectURL(url), 1500);
  }
}
