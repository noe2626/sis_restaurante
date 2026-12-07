import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class ComandasService {
  private apiUrl = environment.urlApi;

  constructor(private http: HttpClient) {}

  private getHeaders(): HttpHeaders {
    const token = localStorage.getItem('userToken');
    return new HttpHeaders().set('Authorization', `Bearer ${token}`);
  }

  tableroMesero(idSucursal: number) {
    return this.http.get(`${this.apiUrl}comandas/tablero-mesero/${idSucursal}`, {
      headers: this.getHeaders()
    });
  }

  abrirCuenta(payload: any) {
    return this.http.post(`${this.apiUrl}comandas/cuentas`, payload, {
      headers: this.getHeaders()
    });
  }

  actualizarCuenta(idCuenta: number, payload: any) {
    return this.http.put(`${this.apiUrl}comandas/cuentas/${idCuenta}`, payload, {
      headers: this.getHeaders()
    });
  }

  agregarComanda(idCuenta: number, payload: any) {
    return this.http.post(`${this.apiUrl}comandas/cuentas/${idCuenta}/comandas`, payload, {
      headers: this.getHeaders()
    });
  }

  cerrarCuenta(idCuenta: number) {
    return this.http.post(`${this.apiUrl}comandas/cuentas/${idCuenta}/cerrar`, {}, {
      headers: this.getHeaders()
    });
  }

  cancelarCuenta(idCuenta: number) {
    return this.http.post(`${this.apiUrl}comandas/cuentas/${idCuenta}/cancelar`, {}, {
      headers: this.getHeaders()
    });
  }

  cancelarComanda(idComanda: number) {
    return this.http.post(`${this.apiUrl}comandas/${idComanda}/cancelar`, {}, {
      headers: this.getHeaders()
    });
  }

  monitorCocina(idSucursal: number) {
    return this.http.get(`${this.apiUrl}comandas/cocina/${idSucursal}`, {
      headers: this.getHeaders()
    });
  }

  actualizarEstatus(idComanda: number, estatus: 'pendiente' | 'en_preparacion' | 'listo' | 'entregado') {
    return this.http.patch(`${this.apiUrl}comandas/${idComanda}/estatus`, { estatus }, {
      headers: this.getHeaders()
    });
  }

  crearDesdeVenta(idVenta: number, notas?: string | null) {
    return this.http.post(
      `${this.apiUrl}comandas/desde-venta/${idVenta}`,
      { notas: notas || null },
      { headers: this.getHeaders() }
    );
  }
}
