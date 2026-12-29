import { NgModule } from '@angular/core';
import { BrowserModule, provideClientHydration } from '@angular/platform-browser';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { LoginComponent } from './auth/login/login.component';
import {FormsModule, ReactiveFormsModule} from '@angular/forms';
import {provideHttpClient, withFetch } from '@angular/common/http';
import { InicioComponent } from './panel/inicio/inicio.component';
import { NavBarComponent } from './panel/nav-bar/nav-bar.component';
import { VentasComponent } from './panel/ventas/ventas.component';
import { NgSelectModule } from '@ng-select/ng-select';
import { ProductosComponent } from './panel/inventarios/productos/productos.component';
import { CategoriasComponent } from './panel/inventarios/categorias/categorias.component';
import { MenuPdfComponent } from './panel/inventarios/menu-pdf/menu-pdf.component';
import { SucursalesComponent } from './auth/sucursales/sucursales.component';
import { InventariosComponent } from './panel/inventarios/inventarios/inventarios.component';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatFormFieldModule } from '@angular/material/form-field';
import { provideAnimations } from '@angular/platform-browser/animations';
import { MatTableModule } from '@angular/material/table';
import { MatSortModule } from '@angular/material/sort';
import { AperturaComponent } from './panel/ventas/cajas/apertura/apertura.component';
import { NavCajaComponent } from './panel/ventas/cajas/nav-caja/nav-caja.component';
import { ProveedoresComponent } from './panel/compras/proveedores/proveedores.component';
import { ComprasComponent } from './panel/compras/compras/compras.component';
import { EditarCompraComponent } from './panel/compras/compras/editar-compra/editar-compra.component';
import { GastosComponent } from './panel/compras/gastos/gastos.component';
import { VentasListaComponent } from './panel/ventas/ventas-lista/ventas-lista.component';
import { NuevaVentaComponent } from './panel/ventas/nueva-venta/nueva-venta.component';
import { ClientesComponent } from './panel/clientes/clientes.component';
import { PromocionesComponent } from './panel/promociones/promociones.component';
import { DashboardComponent } from './panel/dashboard/dashboard.component';
import { UsuariosComponent } from './panel/usuarios/usuarios.component';
import { SucursalesAdminComponent } from './panel/sucursales/sucursales.component';
import { CajasAdminComponent } from './panel/cajas/cajas.component';
import { SesionesCajaComponent } from './panel/sesiones-caja/sesiones-caja.component';
import { PreciosClienteComponent } from './panel/precios-cliente/precios-cliente.component';
import { CanalesVentaComponent } from './panel/canales-venta/canales-venta.component';
import { ReportesComponent } from './panel/reportes/reportes.component';
import { ReporteGeneralComponent } from './panel/reportes/components/reporte-general/reporte-general.component';
import { ReporteCajasComponent } from './panel/reportes/components/reporte-cajas/reporte-cajas.component';
import { ReporteVentasAnalisisComponent } from './panel/reportes/components/reporte-ventas-analisis/reporte-ventas-analisis.component';
import { ReporteComprasDetalladoComponent } from './panel/reportes/components/reporte-compras-detallado/reporte-compras-detallado.component';
import { ReporteVentasDetalladoComponent } from './panel/reportes/components/reporte-ventas-detallado/reporte-ventas-detallado.component';
import { ReporteInventarioComponent } from './panel/reportes/components/reporte-inventario/reporte-inventario.component';
import { ReporteHistoricoInventarioComponent } from './panel/reportes/components/reporte-historico-inventario/reporte-historico-inventario.component';
import { ReporteAjustesInventarioComponent } from './panel/reportes/components/reporte-ajustes-inventario/reporte-ajustes-inventario.component';
import { ReporteComandasComponent } from './panel/reportes/components/reporte-comandas/reporte-comandas.component';
import { ReporteComandasDetalleComponent } from './panel/reportes/components/reporte-comandas-detalle/reporte-comandas-detalle.component';
import { MermasComponent } from './panel/inventarios/mermas/mermas.component';
import { FabricacionesComponent } from './panel/inventarios/fabricaciones/fabricaciones.component';
import { MesasComponent } from './panel/mesas/mesas.component';
import { SeccionesPreparacionComponent } from './panel/secciones-preparacion/secciones-preparacion.component';
import { ReservacionesComponent } from './panel/reservaciones/reservaciones.component';
import { ConfiguracionSistemaComponent } from './panel/configuracion-sistema/configuracion-sistema.component';
import { ComanderoComponent } from './panel/comandas/comandero/comandero.component';
import { CocinaComponent } from './panel/comandas/cocina/cocina.component';
import { FacturacionComponent } from './panel/facturacion/facturacion.component';
import { AsistenciaComponent } from './panel/asistencia/asistencia.component';
import { ManualAyudaComponent } from './shared/manual-ayuda/manual-ayuda.component';
import { BloqueoPantallaComponent } from './shared/bloqueo-pantalla/bloqueo-pantalla.component';
import { NotificacionesPantallaComponent } from './shared/notificaciones-pantalla/notificaciones-pantalla.component';
import { ChecadorKioscoComponent } from './checador/checador-kiosco.component';
import { A11yModule } from "@angular/cdk/a11y";

@NgModule({
  declarations: [
    AppComponent,
    LoginComponent,
    InicioComponent,
    NavBarComponent,
    VentasComponent,
    ProductosComponent,
    CategoriasComponent,
    MenuPdfComponent,
    SucursalesComponent,
    InventariosComponent,
    AperturaComponent,
    NavCajaComponent,
    ProveedoresComponent,
    ComprasComponent,
    EditarCompraComponent,
    GastosComponent,
    VentasListaComponent,
    NuevaVentaComponent,
    ClientesComponent,
    PromocionesComponent,
    DashboardComponent,
    UsuariosComponent,
    SucursalesAdminComponent,
    CajasAdminComponent,
    SesionesCajaComponent,
    PreciosClienteComponent,
    CanalesVentaComponent,
    ReportesComponent,
    ReporteGeneralComponent,
    ReporteCajasComponent,
    ReporteVentasAnalisisComponent,
    ReporteComprasDetalladoComponent,
    ReporteVentasDetalladoComponent,
    ReporteInventarioComponent,
    ReporteHistoricoInventarioComponent,
    ReporteAjustesInventarioComponent,
    ReporteComandasComponent,
    ReporteComandasDetalleComponent,
    MermasComponent,
    FabricacionesComponent,
    MesasComponent,
    SeccionesPreparacionComponent,
    ReservacionesComponent,
    ConfiguracionSistemaComponent,
    ComanderoComponent,
    CocinaComponent,
    FacturacionComponent,
    AsistenciaComponent,
    ManualAyudaComponent,
    BloqueoPantallaComponent,
    NotificacionesPantallaComponent,
    ChecadorKioscoComponent,
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    ReactiveFormsModule,
    NgSelectModule,
    FormsModule,
    MatPaginatorModule,
    MatFormFieldModule,
    MatTableModule,
    MatSortModule,
    A11yModule
],
  providers: [
    provideClientHydration(),
    provideHttpClient(withFetch()),
    provideAnimations()
  ],
  bootstrap: [AppComponent]
})
export class AppModule { }
