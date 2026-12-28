import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class PromocionesService {

  private apiUrl = environment.urlApi;

  constructor(private http: HttpClient) { }

  private getHeaders() {
    const token = localStorage.getItem('userToken');
    return {
      headers: new HttpHeaders().set('Authorization', `Bearer ${token}`)
    };
  }

  listarPromociones(idSucursal?: number) {
    const url = idSucursal ? `${this.apiUrl}promociones?idSucursal=${idSucursal}` : `${this.apiUrl}promociones`;
    return this.http.get(url, this.getHeaders());
  }

  guardarPromocion(promocion: any) {
    if (promocion.id) {
      return this.http.put(`${this.apiUrl}promociones/${promocion.id}`, promocion, this.getHeaders());
    } else {
      return this.http.post(`${this.apiUrl}promociones`, promocion, this.getHeaders());
    }
  }

  toggleActivo(id: number, activo: boolean) {
    return this.http.patch(`${this.apiUrl}promociones/${id}/toggle`, { activo }, this.getHeaders());
  }

  eliminarPromocion(id: number) {
    return this.http.delete(`${this.apiUrl}promociones/${id}`, this.getHeaders());
  }
}
