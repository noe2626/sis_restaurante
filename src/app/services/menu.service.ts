import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class MenuService {
  private apiUrl = environment.urlApi;

  constructor(
    private http: HttpClient,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  private getHeaders(): HttpHeaders {
    const token = isPlatformBrowser(this.platformId) ? (localStorage.getItem('userToken') || '') : '';
    return new HttpHeaders().set('Authorization', `Bearer ${token}`);
  }

  obtenerDatosMenu(idSucursal?: number | null): Observable<any> {
    let params = new HttpParams();
    if (idSucursal && idSucursal > 0) {
      params = params.set('idSucursal', String(idSucursal));
    }
    return this.http.get(`${this.apiUrl}menu/datos`, {
      headers: this.getHeaders(),
      params
    });
  }

  actualizarDescripcionProducto(idProducto: number, descripcion: string): Observable<any> {
    return this.http.patch(
      `${this.apiUrl}menu/producto/${idProducto}/descripcion`,
      { descripcion },
      { headers: this.getHeaders() }
    );
  }
}
