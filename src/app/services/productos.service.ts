import { HttpClient, HttpHeaders, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { PLATFORM_ID, Inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, EMPTY } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class ProductosService {

  private apiUrl = environment.urlApi;

  constructor(private http: HttpClient, @Inject(PLATFORM_ID) private platformId: Object) {}

  resolveImagenUrl(imagen: string | null | undefined): string | null {
    if (!imagen) return null;
    const trimmed = imagen.trim();
    if (!trimmed) return null;

    if (/^data:image\//i.test(trimmed)) {
      return trimmed;
    }

    if (/^https?:\/\//i.test(trimmed)) {
      // Convertir enlaces compartidos de Google Drive a URL directa de imagen
      const driveId = this.extraerGoogleDriveId(trimmed);
      if (driveId) {
        return `https://drive.google.com/thumbnail?id=${driveId}&sz=w600`;
      }
      return trimmed;
    }

    const baseUrl = this.apiUrl.replace(/\/api\/?$/, '/');
    return baseUrl + trimmed.replace(/^\/+/, '');
  }

  private extraerGoogleDriveId(url: string): string | null {
    if (!/drive\.google\.com/i.test(url)) {
      return null;
    }
    const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/i);
    if (fileMatch && fileMatch[1]) {
      return fileMatch[1];
    }
    try {
      const parsed = new URL(url);
      const idParam = parsed.searchParams.get('id');
      if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) {
        return idParam;
      }
    } catch {
      return null;
    }
    return null;
  }

  guardarProducto(producto: any, archivoImagen?: File | null) {
    let token = localStorage.getItem('userToken');
    let idSucursal = localStorage.getItem('idSucursal');
    const header = {
      headers: new HttpHeaders().set('Authorization', `Bearer ${token}`)
    };

    const formData = new FormData();
    formData.append('nombre', producto.nombre ?? '');
    formData.append('descripcion', producto.descripcion ?? '');
    formData.append('codigo', producto.codigo ?? '');
    formData.append('unidad_medida', producto.unidad_medida ?? 'Pza');
    formData.append('inventariar', producto.inventariar ? '1' : '0');
    formData.append('se_vende', producto.se_vende ? '1' : '0');
    formData.append('se_compra', producto.se_compra ? '1' : '0');
    formData.append('idSeccion', producto.idSeccion && Number(producto.idSeccion) > 0 ? String(producto.idSeccion) : '');
    formData.append('idCategoria', producto.idCategoria && Number(producto.idCategoria) > 0 ? String(producto.idCategoria) : '');
    if (producto.clave_sat !== undefined) {
      formData.append('clave_sat', producto.clave_sat || '90101501');
    }
    if (producto.clave_unidad_sat !== undefined) {
      formData.append('clave_unidad_sat', producto.clave_unidad_sat || '');
    }
    if (producto.objeto_imp !== undefined) {
      formData.append('objeto_imp', producto.objeto_imp || '02');
    }

    if (producto.imagen_tipo) {
      formData.append('imagen_tipo', producto.imagen_tipo);
    }
    if (producto.imagen_tipo === 'url') {
      formData.append('imagen_url', producto.imagen_url ?? '');
    }
    if (producto.imagen_tipo === 'servidor' && archivoImagen) {
      formData.append('imagen_archivo', archivoImagen, archivoImagen.name);
    }

    if (producto.id) {
      return this.http.post(`${this.apiUrl}inventario/productos/${producto.id}/${idSucursal}`, formData, header);
    } else {
      return this.http.post(`${this.apiUrl}inventario/productos`, formData, header);
    }
  }

  listarProductos(){
      let token = localStorage.getItem('userToken');
      let idSucursal = localStorage.getItem('idSucursal');
      var header = {
        headers: new HttpHeaders()
          .set('Authorization',  `Bearer ${token}`)
      }
      return this.http.get(`${this.apiUrl}inventario/productos/${idSucursal}`, header);
  }

  listarProductosMasVendidos(){
    let token = localStorage.getItem('userToken');
    let idSucursal = localStorage.getItem('idSucursal');
    var header = {
      headers: new HttpHeaders()
        .set('Authorization',  `Bearer ${token}`)
    }
    return this.http.get(`${this.apiUrl}inventario/productos/vendidos/${idSucursal}`, header);
}

  listarInventario(){
      let token = localStorage.getItem('userToken');
      let idSucursal = localStorage.getItem('idSucursal');
      var header = {
        headers: new HttpHeaders()
          .set('Authorization',  `Bearer ${token}`)
      }
      return this.http.get(`${this.apiUrl}inventario/inventario/${idSucursal}`, header);
    
  }

  getInventarioProducto(idProducto: number, idSucursal?: number){
    let token = localStorage.getItem('userToken');
    let sucursalId = idSucursal || localStorage.getItem('idSucursal');
    var header = {
      headers: new HttpHeaders()
        .set('Authorization',  `Bearer ${token}`)
    }
    return this.http.get(`${this.apiUrl}inventario/${sucursalId}/${idProducto}`, header);
  }

  modificarInventario(data:any){
      let token = localStorage.getItem('userToken');
      let idSucursal = localStorage.getItem('idSucursal');
      var header = {
        headers: new HttpHeaders()
          .set('Authorization',  `Bearer ${token}`)
      }
      return this.http.put(`${this.apiUrl}inventario/inventario/${idSucursal}`, data, header);
    
  }

  setInventarioProducto(data:any){
    let token = localStorage.getItem('userToken');
      var header = {
        headers: new HttpHeaders()
          .set('Authorization',  `Bearer ${token}`)
      }
      return this.http.put(`${this.apiUrl}inventario/productos`, data, header);
  }

  guardarComponentesProducto(data: any){
    let token = localStorage.getItem('userToken');
      var header = {
        headers: new HttpHeaders()
          .set('Authorization',  `Bearer ${token}`)
      }
    return this.http.post(`${this.apiUrl}inventario/productos/componentes`, data, header);
  }
  
  getComponentesProducto(idProducto: number){
    let token = localStorage.getItem('userToken');
      var header = {
        headers: new HttpHeaders()
          .set('Authorization',  `Bearer ${token}`)
      }
    return this.http.get(`${this.apiUrl}inventario/productos/componentes/${idProducto}`, header);
  }

  deleteComponentesProducto(idComponente: number){
    let token = localStorage.getItem('userToken');
      var header = {
        headers: new HttpHeaders()
          .set('Authorization',  `Bearer ${token}`)
      }
    return this.http.delete(`${this.apiUrl}inventario/productos/componentes/${idComponente}`, header);
  }
  
  guardarRecetaProducto(data: any){
    let token = localStorage.getItem('userToken');
      var header = {
        headers: new HttpHeaders()
          .set('Authorization',  `Bearer ${token}`)
      }
    return this.http.post(`${this.apiUrl}inventario/productos/receta`, data, header);
  }
  
  getRecetaProducto(idProducto: number){
    let token = localStorage.getItem('userToken');
      var header = {
        headers: new HttpHeaders()
          .set('Authorization',  `Bearer ${token}`)
      }
    return this.http.get(`${this.apiUrl}inventario/productos/receta/${idProducto}`, header);
  }

  deleteRecetaProducto(idReceta: number){
    let token = localStorage.getItem('userToken');
      var header = {
        headers: new HttpHeaders()
          .set('Authorization',  `Bearer ${token}`)
      }
    return this.http.delete(`${this.apiUrl}inventario/productos/receta/${idReceta}`, header);
  }

  descargarPlantillaExcel(): Observable<HttpResponse<Blob>> {
    const token = isPlatformBrowser(this.platformId) ? (localStorage.getItem('userToken') || '') : '';
    const headers = new HttpHeaders().set('Authorization', `Bearer ${token}`);
    return this.http.get(`${this.apiUrl}inventario/productos/plantilla-excel`, {
      headers,
      responseType: 'blob',
      observe: 'response'
    });
  }

  importarExcelProductos(archivo: File, preview: boolean, modoDuplicados: 'omitir' | 'actualizar' = 'omitir'): Observable<any> {
    const token = isPlatformBrowser(this.platformId) ? (localStorage.getItem('userToken') || '') : '';
    const idSucursal = isPlatformBrowser(this.platformId) ? (localStorage.getItem('idSucursal') || '') : '';
    const headers = new HttpHeaders().set('Authorization', `Bearer ${token}`);

    const formData = new FormData();
    formData.append('archivo', archivo, archivo.name);
    formData.append('preview', preview ? '1' : '0');
    formData.append('modo_duplicados', modoDuplicados);
    if (idSucursal) {
      formData.append('idSucursal', idSucursal);
    }

    return this.http.post(`${this.apiUrl}inventario/productos/importar-excel`, formData, { headers });
  }

}
