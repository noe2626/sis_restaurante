import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { ConfiguracionSistemaService } from './configuracion-sistema.service';

export interface CatalogoSatItem {
  clave: string;
  descripcion: string;
}

export interface CatalogosSat {
  regimenes_fiscales: CatalogoSatItem[];
  usos_cfdi: CatalogoSatItem[];
  formas_pago: CatalogoSatItem[];
  motivos_cancelacion: CatalogoSatItem[];
  periodicidades_global: CatalogoSatItem[];
  meses_global: CatalogoSatItem[];
}

export const CATALOGOS_SAT_DEFAULT: CatalogosSat = {
  regimenes_fiscales: [
    { clave: '601', descripcion: '601 - General de Ley Personas Morales' },
    { clave: '603', descripcion: '603 - Personas Morales con Fines no Lucrativos' },
    { clave: '605', descripcion: '605 - Sueldos y Salarios e Ingresos Asimilados' },
    { clave: '606', descripcion: '606 - Arrendamiento' },
    { clave: '608', descripcion: '608 - Demás ingresos' },
    { clave: '612', descripcion: '612 - Personas Físicas con Actividades Empresariales y Profesionales' },
    { clave: '616', descripcion: '616 - Sin obligaciones fiscales' },
    { clave: '620', descripcion: '620 - Sociedades Cooperativas de Producción' },
    { clave: '621', descripcion: '621 - Incorporación Fiscal' },
    { clave: '625', descripcion: '625 - Actividades Empresariales con ingresos a través de Plataformas Tecnológicas' },
    { clave: '626', descripcion: '626 - Régimen Simplificado de Confianza (RESICO)' }
  ],
  usos_cfdi: [
    { clave: 'G03', descripcion: 'G03 - Gastos en general' },
    { clave: 'G01', descripcion: 'G01 - Adquisición de mercancías' },
    { clave: 'S01', descripcion: 'S01 - Sin efectos fiscales' },
    { clave: 'CP01', descripcion: 'CP01 - Pagos' },
    { clave: 'D01', descripcion: 'D01 - Honorarios médicos, dentales y gastos hospitalarios' },
    { clave: 'I08', descripcion: 'I08 - Otra maquinaria y equipo' }
  ],
  formas_pago: [
    { clave: '01', descripcion: '01 - Efectivo' },
    { clave: '02', descripcion: '02 - Cheque nominativo' },
    { clave: '03', descripcion: '03 - Transferencia electrónica de fondos' },
    { clave: '04', descripcion: '04 - Tarjeta de crédito' },
    { clave: '28', descripcion: '28 - Tarjeta de débito' },
    { clave: '99', descripcion: '99 - Por definir' }
  ],
  motivos_cancelacion: [
    { clave: '01', descripcion: '01 - Comprobante emitido con errores con relación (requiere UUID sustituto)' },
    { clave: '02', descripcion: '02 - Comprobante emitido con errores sin relación' },
    { clave: '03', descripcion: '03 - No se llevó a cabo la operación' },
    { clave: '04', descripcion: '04 - Operación nominativa relacionada en la factura global' }
  ],
  periodicidades_global: [
    { clave: '01', descripcion: '01 - Diario' },
    { clave: '02', descripcion: '02 - Semanal' },
    { clave: '03', descripcion: '03 - Quincenal' },
    { clave: '04', descripcion: '04 - Mensual' }
  ],
  meses_global: [
    { clave: '01', descripcion: '01 - Enero' },
    { clave: '02', descripcion: '02 - Febrero' },
    { clave: '03', descripcion: '03 - Marzo' },
    { clave: '04', descripcion: '04 - Abril' },
    { clave: '05', descripcion: '05 - Mayo' },
    { clave: '06', descripcion: '06 - Junio' },
    { clave: '07', descripcion: '07 - Julio' },
    { clave: '08', descripcion: '08 - Agosto' },
    { clave: '09', descripcion: '09 - Septiembre' },
    { clave: '10', descripcion: '10 - Octubre' },
    { clave: '11', descripcion: '11 - Noviembre' },
    { clave: '12', descripcion: '12 - Diciembre' }
  ]
};

@Injectable({
  providedIn: 'root'
})
export class FacturacionService {
  private apiUrl = environment.urlApi;

  constructor(
    private http: HttpClient,
    private configService: ConfiguracionSistemaService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  private getHeaders(): HttpHeaders {
    const token = isPlatformBrowser(this.platformId) ? (localStorage.getItem('userToken') || '') : '';
    return new HttpHeaders().set('Authorization', `Bearer ${token}`);
  }

  getCatalogos(): Observable<any> {
    return this.http.get(`${this.apiUrl}facturacion/catalogos`, { headers: this.getHeaders() });
  }

  getConfig(): Observable<any> {
    return this.http.get(`${this.apiUrl}facturacion/config`, { headers: this.getHeaders() });
  }

  saveConfig(payload: any): Observable<any> {
    return this.http.post(`${this.apiUrl}facturacion/config`, payload, { headers: this.getHeaders() }).pipe(
      tap((res: any) => {
        if (res && res.success) {
          this.configService.cargarConfiguracion().subscribe({ error: () => {} });
        }
      })
    );
  }

  probarConexion(payload: any): Observable<any> {
    return this.http.post(`${this.apiUrl}facturacion/probar-conexion`, payload, { headers: this.getHeaders() });
  }

  listarFacturas(filtros: {
    idSucursal?: number;
    fecha_inicio?: string;
    fecha_fin?: string;
    estatus?: string;
    tipo?: string;
    busqueda?: string;
  } = {}): Observable<any> {
    let params = new HttpParams();
    Object.entries(filtros).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        params = params.set(k, String(v));
      }
    });
    return this.http.get(`${this.apiUrl}facturacion/facturas`, {
      headers: this.getHeaders(),
      params
    });
  }

  getVentasPendientesGlobal(idSucursal: number, fechaInicio: string, fechaFin: string): Observable<any> {
    const params = new HttpParams()
      .set('idSucursal', String(idSucursal))
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);
    return this.http.get(`${this.apiUrl}facturacion/ventas-pendientes-global`, {
      headers: this.getHeaders(),
      params
    });
  }

  timbrarVenta(idVenta: number, payload: any): Observable<any> {
    return this.http.post(`${this.apiUrl}facturacion/timbrar-venta/${idVenta}`, payload, {
      headers: this.getHeaders()
    });
  }

  timbrarGlobal(payload: any): Observable<any> {
    return this.http.post(`${this.apiUrl}facturacion/timbrar-global`, payload, {
      headers: this.getHeaders()
    });
  }

  descargarArchivo(idFactura: number, formato: 'pdf' | 'xml'): Observable<Blob> {
    return this.http.get(`${this.apiUrl}facturacion/facturas/${idFactura}/descargar/${formato}`, {
      headers: this.getHeaders(),
      responseType: 'blob'
    });
  }

  enviarCorreo(idFactura: number, email: string): Observable<any> {
    return this.http.post(
      `${this.apiUrl}facturacion/facturas/${idFactura}/enviar-correo`,
      { email },
      { headers: this.getHeaders() }
    );
  }

  cancelarFactura(idFactura: number, motivo: string, uuidSustitucion?: string): Observable<any> {
    return this.http.post(
      `${this.apiUrl}facturacion/facturas/${idFactura}/cancelar`,
      { motivo, uuid_sustitucion: uuidSustitucion || null },
      { headers: this.getHeaders() }
    );
  }

  /**
   * Extrae el mensaje real de error cuando una petición con responseType:'blob' devuelve JSON de error.
   */
  async leerErrorBlob(err: any, fallback: string): Promise<string> {
    if (err?.error?.message) {
      return err.error.message;
    }
    if (err?.error instanceof Blob) {
      try {
        const text = await err.error.text();
        const parsed = JSON.parse(text);
        if (parsed?.message) {
          return parsed.message;
        }
      } catch {
        // Ignorar si no es JSON válido
      }
    }
    return fallback;
  }
}
