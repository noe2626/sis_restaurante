import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface CategoriaProducto {
  id: number;
  nombre: string;
  descripcion?: string | null;
  color: string;
  icono: string;
  orden: number;
  mostrar_en_menu: boolean;
  activo: boolean;
  productos_count?: number;
}

export const CATEGORIA_COLORES_PRESET: string[] = [
  '#0b1e3d', // Marino POSComandex
  '#ea580c', // Naranja fuego
  '#16a34a', // Verde fresco
  '#2563eb', // Azul
  '#dc2626', // Rojo
  '#d97706', // Ámbar
  '#7c3aed', // Morado
  '#0891b2', // Turquesa
  '#db2777', // Rosa
  '#475569'  // Gris pizarra
];

export const CATEGORIA_ICONOS_PRESET: Array<{ icon: string; label: string }> = [
  { icon: 'bi-tag-fill', label: 'General' },
  { icon: 'bi-egg-fried', label: 'Platillos' },
  { icon: 'bi-fire', label: 'Parrilla / Asados' },
  { icon: 'bi-cup-straw', label: 'Bebidas frías' },
  { icon: 'bi-cup-hot-fill', label: 'Café / Calientes' },
  { icon: 'bi-cake2-fill', label: 'Postres' },
  { icon: 'bi-basket-fill', label: 'Entradas / Botanas' },
  { icon: 'bi-sun-fill', label: 'Desayunos' },
  { icon: 'bi-stars', label: 'Especialidades' },
  { icon: 'bi-bag-fill', label: 'Paquetes / Combos' },
  { icon: 'bi-droplet-fill', label: 'Salsas / Extras' },
  { icon: 'bi-box-seam-fill', label: 'Insumos' }
];

@Injectable({
  providedIn: 'root'
})
export class CategoriasService {
  private apiUrl = environment.urlApi;

  constructor(
    private http: HttpClient,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  private getHeaders(): HttpHeaders {
    const token = isPlatformBrowser(this.platformId) ? (localStorage.getItem('userToken') || '') : '';
    return new HttpHeaders().set('Authorization', `Bearer ${token}`);
  }

  listarCategorias(soloActivas: boolean = false, soloMenu: boolean = false): Observable<any> {
    let params = new HttpParams();
    if (soloActivas) params = params.set('soloActivas', '1');
    if (soloMenu) params = params.set('soloMenu', '1');
    return this.http.get(`${this.apiUrl}categorias`, {
      headers: this.getHeaders(),
      params
    });
  }

  crearCategoria(payload: Partial<CategoriaProducto>): Observable<any> {
    return this.http.post(`${this.apiUrl}categorias`, payload, {
      headers: this.getHeaders()
    });
  }

  actualizarCategoria(id: number, payload: Partial<CategoriaProducto>): Observable<any> {
    return this.http.put(`${this.apiUrl}categorias/${id}`, payload, {
      headers: this.getHeaders()
    });
  }

  eliminarCategoria(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}categorias/${id}`, {
      headers: this.getHeaders()
    });
  }
}
