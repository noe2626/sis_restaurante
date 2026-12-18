import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface CategoriaGastoItem {
  id: number;
  nombre: string;
  color: string;
  icono: string;
  activo: boolean;
  gastos_count?: number;
}

@Injectable({
  providedIn: 'root'
})
export class GastosService {
  private apiUrl = environment.urlApi;

  constructor(
    private http: HttpClient,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  private getHeaders(): HttpHeaders {
    const token = isPlatformBrowser(this.platformId) ? (localStorage.getItem('userToken') || '') : '';
    return new HttpHeaders().set('Authorization', `Bearer ${token}`);
  }

  listarCategorias(): Observable<any> {
    return this.http.get(`${this.apiUrl}gastos/categorias`, { headers: this.getHeaders() });
  }

  crearCategoria(payload: { nombre: string; color?: string; icono?: string }): Observable<any> {
    return this.http.post(`${this.apiUrl}gastos/categorias`, payload, { headers: this.getHeaders() });
  }

  eliminarCategoria(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}gastos/categorias/${id}`, { headers: this.getHeaders() });
  }

  listarGastos(filtros: {
    idSucursal?: string | number;
    fecha_inicio?: string;
    fecha_fin?: string;
    idCategoriaGasto?: number;
    metodo_pago?: string;
    estatus?: string;
    solo_recurrentes?: boolean;
    busqueda?: string;
  } = {}): Observable<any> {
    let params = new HttpParams();
    Object.entries(filtros).forEach(([k, v]) => {
      if (v === undefined || v === null) return;
      if (typeof v === 'boolean') {
        if (v) params = params.set(k, '1');
        return;
      }
      if (String(v).trim() !== '' && String(v) !== '0') {
        params = params.set(k, String(v));
      }
    });
    return this.http.get(`${this.apiUrl}gastos`, { headers: this.getHeaders(), params });
  }

  crearGasto(payload: any): Observable<any> {
    return this.http.post(`${this.apiUrl}gastos`, payload, { headers: this.getHeaders() });
  }

  actualizarGasto(id: number, payload: any): Observable<any> {
    return this.http.put(`${this.apiUrl}gastos/${id}`, payload, { headers: this.getHeaders() });
  }

  cancelarGasto(id: number, motivo: string): Observable<any> {
    return this.http.post(`${this.apiUrl}gastos/${id}/cancelar`, { motivo }, { headers: this.getHeaders() });
  }
}
