import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class ReportesService {

  private apiUrl = environment.urlApi;

  constructor(private http: HttpClient) { }

  obtenerReporte(fechaInicio: string, fechaFin: string, idSucursal?: number) {
    const token = localStorage.getItem('userToken');
    const header = {
      headers: new HttpHeaders().set('Authorization', `Bearer ${token}`)
    };

    let params = new HttpParams()
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);

    if (idSucursal) {
      params = params.set('idSucursal', idSucursal.toString());
    }

    return this.http.get(`${this.apiUrl}reportes`, { ...header, params });
  }

  obtenerReporteCajas(fechaInicio: string, fechaFin: string, idSucursal?: number) {
    const token = localStorage.getItem('userToken');
    const header = {
      headers: new HttpHeaders().set('Authorization', `Bearer ${token}`)
    };

    let params = new HttpParams()
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);

    if (idSucursal) {
      params = params.set('idSucursal', idSucursal.toString());
    }

    return this.http.get(`${this.apiUrl}reportes/cajas`, { ...header, params });
  }

  obtenerReporteVentasHora(fechaInicio: string, fechaFin: string, idSucursal?: number) {
    const token = localStorage.getItem('userToken');
    const header = {
      headers: new HttpHeaders().set('Authorization', `Bearer ${token}`)
    };

    let params = new HttpParams()
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);

    if (idSucursal) {
      params = params.set('idSucursal', idSucursal.toString());
    }

    return this.http.get(`${this.apiUrl}reportes/ventas-hora`, { ...header, params });
  }

  obtenerReporteVentasDia(fechaInicio: string, fechaFin: string, idSucursal?: number) {
    const token = localStorage.getItem('userToken');
    const header = {
      headers: new HttpHeaders().set('Authorization', `Bearer ${token}`)
    };

    let params = new HttpParams()
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);

    if (idSucursal) {
      params = params.set('idSucursal', idSucursal.toString());
    }

    return this.http.get(`${this.apiUrl}reportes/ventas-dia`, { ...header, params });
  }

  obtenerReporteComprasDetallado(fechaInicio: string, fechaFin: string, idSucursal?: number, idProducto?: number | number[] | string, idProveedor?: number, tipoPago?: string) {
    const token = localStorage.getItem('userToken');
    const header = {
      headers: new HttpHeaders().set('Authorization', `Bearer ${token}`)
    };

    let params = new HttpParams()
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);

    if (idSucursal) {
      params = params.set('idSucursal', idSucursal.toString());
    }
    if (idProducto) {
      if (Array.isArray(idProducto)) {
        if (idProducto.length > 0) {
          params = params.set('idProducto', idProducto.join(','));
        }
      } else {
        params = params.set('idProducto', idProducto.toString());
      }
    }
    if (idProveedor) {
      params = params.set('idProveedor', idProveedor.toString());
    }
    if (tipoPago) {
      params = params.set('tipo_pago', tipoPago);
    }

    return this.http.get(`${this.apiUrl}reportes/compras-detallado`, { ...header, params });
  }

  obtenerReporteVentasDetallado(fechaInicio: string, fechaFin: string, idSucursal?: number, idProducto?: number | number[] | string, idCliente?: number, tipoPago?: string) {
    const token = localStorage.getItem('userToken');
    const header = {
      headers: new HttpHeaders().set('Authorization', `Bearer ${token}`)
    };

    let params = new HttpParams()
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);

    if (idSucursal) {
      params = params.set('idSucursal', idSucursal.toString());
    }
    if (idProducto) {
      if (Array.isArray(idProducto)) {
        if (idProducto.length > 0) {
          params = params.set('idProducto', idProducto.join(','));
        }
      } else {
        params = params.set('idProducto', idProducto.toString());
      }
    }
    if (idCliente) {
      params = params.set('idCliente', idCliente.toString());
    }
    if (tipoPago) {
      params = params.set('tipo_pago', tipoPago);
    }

    return this.http.get(`${this.apiUrl}reportes/ventas-detallado`, { ...header, params });
  }

  obtenerReporteInventario(idSucursal?: number) {
    const token = localStorage.getItem('userToken');
    const header = {
      headers: new HttpHeaders().set('Authorization', `Bearer ${token}`)
    };

    let params = new HttpParams();
    if (idSucursal) {
      params = params.set('idSucursal', idSucursal.toString());
    }

    return this.http.get(`${this.apiUrl}reportes/inventario`, { ...header, params });
  }

  obtenerReporteHistoricoInventario(fechaInicio: string, fechaFin: string, idSucursal?: number, idProducto?: number) {
    const token = localStorage.getItem('userToken');
    const header = {
      headers: new HttpHeaders().set('Authorization', `Bearer ${token}`)
    };

    let params = new HttpParams()
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);

    if (idSucursal) {
      params = params.set('idSucursal', idSucursal.toString());
    }
    if (idProducto) {
      params = params.set('idProducto', idProducto.toString());
    }

    return this.http.get(`${this.apiUrl}reportes/historico-inventario`, { ...header, params });
  }

  obtenerReporteAjustesInventario(fechaInicio: string, fechaFin: string, idSucursal?: number, idProducto?: number) {
    const token = localStorage.getItem('userToken');
    const header = {
      headers: new HttpHeaders().set('Authorization', `Bearer ${token}`)
    };

    let params = new HttpParams()
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);

    if (idSucursal) {
      params = params.set('idSucursal', idSucursal.toString());
    }
    if (idProducto) {
      params = params.set('idProducto', idProducto.toString());
    }

    return this.http.get(`${this.apiUrl}reportes/ajustes-inventario`, { ...header, params });
  }

  obtenerReporteComandas(
    fechaInicio: string,
    fechaFin: string,
    idSucursal?: number,
    idMesero?: number,
    idCocinero?: number,
    estatus?: string
  ) {
    const token = localStorage.getItem('userToken');
    const header = {
      headers: new HttpHeaders().set('Authorization', `Bearer ${token}`)
    };

    let params = new HttpParams()
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);

    if (idSucursal) params = params.set('idSucursal', idSucursal.toString());
    if (idMesero) params = params.set('idMesero', idMesero.toString());
    if (idCocinero) params = params.set('idCocinero', idCocinero.toString());
    if (estatus && estatus !== 'todos') params = params.set('estatus', estatus);

    return this.http.get(`${this.apiUrl}reportes/comandas`, { ...header, params });
  }

  obtenerReporteComandasDetalle(
    fechaInicio: string,
    fechaFin: string,
    idSucursal?: number,
    folio?: string,
    idMesero?: number,
    idCocinero?: number,
    estatus?: string
  ) {
    const token = localStorage.getItem('userToken');
    const header = {
      headers: new HttpHeaders().set('Authorization', `Bearer ${token}`)
    };

    let params = new HttpParams()
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);

    if (idSucursal) params = params.set('idSucursal', idSucursal.toString());
    if (folio && folio.trim() !== '') params = params.set('folio', folio.trim());
    if (idMesero) params = params.set('idMesero', idMesero.toString());
    if (idCocinero) params = params.set('idCocinero', idCocinero.toString());
    if (estatus && estatus !== 'todos') params = params.set('estatus', estatus);

    return this.http.get(`${this.apiUrl}reportes/comandas-detalle`, { ...header, params });
  }
}
