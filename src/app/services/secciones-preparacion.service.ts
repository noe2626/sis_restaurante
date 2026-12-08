import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class SeccionesPreparacionService {
  private apiUrl = environment.urlApi;

  constructor(private http: HttpClient) {}

  private getHeaders(): HttpHeaders {
    const token = localStorage.getItem('userToken');
    return new HttpHeaders().set('Authorization', `Bearer ${token}`);
  }

  listarSecciones(idSucursal?: number | null, soloActivas: boolean = false) {
    let params = new HttpParams();
    if (idSucursal) {
      params = params.set('idSucursal', idSucursal.toString());
    }
    if (soloActivas) {
      params = params.set('soloActivas', '1');
    }
    return this.http.get(`${this.apiUrl}secciones-preparacion`, {
      headers: this.getHeaders(),
      params
    });
  }

  guardarSeccion(seccion: any) {
    const headers = this.getHeaders();
    if (seccion.id) {
      return this.http.put(`${this.apiUrl}secciones-preparacion/${seccion.id}`, seccion, { headers });
    }
    return this.http.post(`${this.apiUrl}secciones-preparacion`, seccion, { headers });
  }

  eliminarSeccion(id: number) {
    return this.http.delete(`${this.apiUrl}secciones-preparacion/${id}`, {
      headers: this.getHeaders()
    });
  }
}
