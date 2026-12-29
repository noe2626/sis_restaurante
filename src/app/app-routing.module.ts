import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { LoginComponent } from './auth/login/login.component';
import { InicioComponent } from './panel/inicio/inicio.component';
import { VentasComponent } from './panel/ventas/ventas.component';
import { ProductosComponent } from './panel/inventarios/productos/productos.component';
import { CategoriasComponent } from './panel/inventarios/categorias/categorias.component';
import { MenuPdfComponent } from './panel/inventarios/menu-pdf/menu-pdf.component';
import { SucursalesComponent } from './auth/sucursales/sucursales.component';
import { InventariosComponent } from './panel/inventarios/inventarios/inventarios.component';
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
import { ChecadorKioscoComponent } from './checador/checador-kiosco.component';

// Guards
import { authGuard } from './guards/auth.guard';
import { loginGuard } from './guards/login.guard';
import { branchGuard } from './guards/branch.guard';
import { roleGuard } from './guards/role.guard';

const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', component: LoginComponent, canActivate: [loginGuard] },
  { path: 'checador', component: ChecadorKioscoComponent },
  {
    path: 'panel',
    component: InicioComponent,
    canActivate: [authGuard, branchGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: DashboardComponent, canActivate: [roleGuard], data: { roles: [1, 2, 3], permiso: 'dashboard', permisos: ['dashboard', 'dashboard-cajero'] } },
      { path: 'productos', component: ProductosComponent, canActivate: [roleGuard], data: { roles: [1, 2], permiso: 'productos' } },
      { path: 'categorias', component: CategoriasComponent, canActivate: [roleGuard], data: { roles: [1, 2], permiso: 'productos' } },
      { path: 'menu', component: MenuPdfComponent, canActivate: [roleGuard], data: { roles: [1, 2], permiso: 'productos' } },
      { path: 'inventarios', component: InventariosComponent, canActivate: [roleGuard], data: { roles: [1, 2], permiso: 'inventarios' } },
      { path: 'mermas', component: MermasComponent, canActivate: [roleGuard], data: { roles: [1, 2], permiso: 'mermas' } },
      { path: 'fabricaciones', component: FabricacionesComponent, canActivate: [roleGuard], data: { roles: [1, 2], permiso: 'fabricaciones' } },
      { path: 'proveedores', component: ProveedoresComponent, canActivate: [roleGuard], data: { roles: [1, 2, 7], permiso: 'proveedores' } },
      { path: 'compras', component: ComprasComponent, canActivate: [roleGuard], data: { roles: [1, 2, 7], permiso: 'compras' } },
      { path: 'compras/editar', component: EditarCompraComponent, canActivate: [roleGuard], data: { roles: [1, 2, 7], permiso: 'compras' } },
      { path: 'gastos', component: GastosComponent, canActivate: [roleGuard], data: { roles: [1, 2, 7], permiso: 'gastos' } },
      { path: 'ventas', component: VentasListaComponent, canActivate: [roleGuard], data: { roles: [1, 2, 7], permiso: 'ventas' } },
      { path: 'ventas/nueva', component: NuevaVentaComponent, canActivate: [roleGuard], data: { roles: [1, 2, 7], permiso: 'ventas' } },
      { path: 'clientes', component: ClientesComponent, canActivate: [roleGuard], data: { roles: [1, 2, 3, 7], permiso: 'clientes' } },
      { path: 'promociones', component: PromocionesComponent, canActivate: [roleGuard], data: { roles: [1, 2], permiso: 'promociones' } },
      { path: 'precios-cliente', component: PreciosClienteComponent, canActivate: [roleGuard], data: { roles: [1, 2], permiso: 'precios-cliente' } },
      { path: 'canales-venta', component: CanalesVentaComponent, canActivate: [roleGuard], data: { roles: [1], permiso: 'canales-venta' } },
      { path: 'configuracion', component: ConfiguracionSistemaComponent, canActivate: [roleGuard], data: { roles: [1], permiso: 'configuracion' } },
      { path: 'reportes', component: ReportesComponent, canActivate: [roleGuard], data: { roles: [1, 2, 7], permiso: 'reportes' } },
      { path: 'facturacion', component: FacturacionComponent, canActivate: [roleGuard], data: { roles: [1, 7], permiso: 'facturacion', requireFacturacion: true } },
      { path: 'usuarios', component: UsuariosComponent, canActivate: [roleGuard], data: { roles: [1], permiso: 'usuarios' } },
      { path: 'sucursales', component: SucursalesAdminComponent, canActivate: [roleGuard], data: { roles: [1], permiso: 'sucursales' } },
      { path: 'cajas', component: CajasAdminComponent, canActivate: [roleGuard], data: { roles: [1], permiso: 'cajas' } },
      { path: 'sesiones-caja', component: SesionesCajaComponent, canActivate: [roleGuard], data: { roles: [1, 2], permiso: 'sesiones-caja' } },
      { path: 'mesas', component: MesasComponent, canActivate: [roleGuard], data: { roles: [1, 2], permiso: 'mesas' } },
      { path: 'secciones-preparacion', component: SeccionesPreparacionComponent, canActivate: [roleGuard], data: { roles: [1, 2], permiso: 'secciones-preparacion' } },
      { path: 'asistencia', component: AsistenciaComponent, canActivate: [roleGuard], data: { roles: [1, 2, 7], permiso: 'asistencia' } },
      { path: 'reservaciones', component: ReservacionesComponent, canActivate: [roleGuard], data: { roles: [1, 2, 3], permiso: 'reservaciones' } },
      { path: 'comandero', component: ComanderoComponent, canActivate: [roleGuard], data: { roles: [1, 2, 3, 5], permiso: 'comandero', fullScreen: true } },
      { path: 'preparacion', component: CocinaComponent, canActivate: [roleGuard], data: { roles: [1, 2, 3, 4], permiso: 'preparacion', fullScreen: true } },
      { path: 'cocina', redirectTo: 'preparacion', pathMatch: 'full' }
    ]
  },
  { path: 'sucursales', component: SucursalesComponent, canActivate: [authGuard] },
  { path: 'ventas', component: VentasComponent, canActivate: [authGuard, branchGuard, roleGuard], data: { roles: [1, 2, 3], permiso: 'pos' } }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
