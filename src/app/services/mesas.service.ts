import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class MesasService {
  private apiUrl = environment.urlApi;

  constructor(private http: HttpClient) {}

  private getHeaders(): HttpHeaders {
    const token = localStorage.getItem('userToken');
    return new HttpHeaders().set('Authorization', `Bearer ${token}`);
  }

  listarMesas(idSucursal?: number | null, soloActivas: boolean = false) {
    let params = new HttpParams();
    if (idSucursal) {
      params = params.set('idSucursal', idSucursal.toString());
    }
    if (soloActivas) {
      params = params.set('soloActivas', '1');
    }
    return this.http.get(`${this.apiUrl}mesas`, { headers: this.getHeaders(), params });
  }

  guardarMesa(mesa: any) {
    const headers = this.getHeaders();
    if (mesa.id) {
      return this.http.put(`${this.apiUrl}mesas/${mesa.id}`, mesa, { headers });
    }
    return this.http.post(`${this.apiUrl}mesas`, mesa, { headers });
  }

  eliminarMesa(id: number) {
    return this.http.delete(`${this.apiUrl}mesas/${id}`, { headers: this.getHeaders() });
  }
}
