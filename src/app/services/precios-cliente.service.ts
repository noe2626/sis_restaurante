import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class PreciosClienteService {

  private apiUrl = environment.urlApi;

  constructor(private http: HttpClient) { }

  private getHeaders() {
    const token = localStorage.getItem('userToken');
    return {
      headers: new HttpHeaders().set('Authorization', `Bearer ${token}`)
    };
  }

  listarPreciosCliente(idSucursal?: number) {
    const url = idSucursal ? `${this.apiUrl}precios-cliente?idSucursal=${idSucursal}` : `${this.apiUrl}precios-cliente`;
    return this.http.get(url, this.getHeaders());
  }

  obtenerPrecioBaseReferencia(idProducto: number, idSucursal?: number | null) {
    let params = new HttpParams().set('idProducto', String(idProducto));
    if (idSucursal && idSucursal > 0) {
      params = params.set('idSucursal', String(idSucursal));
    }
    return this.http.get(`${this.apiUrl}precios-cliente/precio-base`, {
      ...this.getHeaders(),
      params
    });
  }

  guardarPrecioCliente(precioCliente: any) {
    if (precioCliente.id) {
      return this.http.put(`${this.apiUrl}precios-cliente/${precioCliente.id}`, precioCliente, this.getHeaders());
    } else {
      return this.http.post(`${this.apiUrl}precios-cliente`, precioCliente, this.getHeaders());
    }
  }

  toggleActivo(id: number, activo: boolean) {
    return this.http.patch(`${this.apiUrl}precios-cliente/${id}/toggle`, { activo }, this.getHeaders());
  }

  eliminarPrecioCliente(id: number) {
    return this.http.delete(`${this.apiUrl}precios-cliente/${id}`, this.getHeaders());
  }
}
