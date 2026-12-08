import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class ReservacionesService {
  private apiUrl = environment.urlApi;

  constructor(private http: HttpClient) {}

  private getHeaders(): HttpHeaders {
    const token = localStorage.getItem('userToken');
    return new HttpHeaders().set('Authorization', `Bearer ${token}`);
  }

  listarReservaciones(filtros: {
    idSucursal: number;
    fecha_inicio?: string;
    fecha_fin?: string;
    estatus?: string;
    q?: string;
  }) {
    let params = new HttpParams().set('idSucursal', filtros.idSucursal.toString());
    if (filtros.fecha_inicio) params = params.set('fecha_inicio', filtros.fecha_inicio);
    if (filtros.fecha_fin) params = params.set('fecha_fin', filtros.fecha_fin);
    if (filtros.estatus && filtros.estatus !== 'todos') params = params.set('estatus', filtros.estatus);
    if (filtros.q && filtros.q.trim() !== '') params = params.set('q', filtros.q.trim());

    return this.http.get(`${this.apiUrl}reservaciones`, {
      headers: this.getHeaders(),
      params
    });
  }

  guardarReservacion(payload: any) {
    const headers = this.getHeaders();
    if (payload.id) {
      return this.http.put(`${this.apiUrl}reservaciones/${payload.id}`, payload, { headers });
    }
    return this.http.post(`${this.apiUrl}reservaciones`, payload, { headers });
  }

  cambiarEstatus(id: number, estatus: string) {
    return this.http.patch(
      `${this.apiUrl}reservaciones/${id}/estatus`,
      { estatus },
      { headers: this.getHeaders() }
    );
  }

  eliminarReservacion(id: number) {
    return this.http.delete(`${this.apiUrl}reservaciones/${id}`, {
      headers: this.getHeaders()
    });
  }
}
