import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Subscription } from 'rxjs';
import { MatPaginator } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { MatTableDataSource } from '@angular/material/table';
import { VentasService } from '../../../services/ventas.service';
import { ComandasService } from '../../../services/comandas.service';
import { ConfiguracionSistemaService } from '../../../services/configuracion-sistema.service';
import { CATALOGOS_SAT_DEFAULT, CatalogosSat, FacturacionService } from '../../../services/facturacion.service';
import Swal from 'sweetalert2';
import { PrintService, TicketData } from '../../../services/print.service';
import CryptoJS from 'crypto-js';
import { environment } from '../../../../environments/environment';
import { Router } from '@angular/router';

declare var bootstrap: any;

@Component({
  selector: 'app-ventas-lista',
  templateUrl: './ventas-lista.component.html',
  styleUrl: './ventas-lista.component.css'
})
export class VentasListaComponent implements OnInit, OnDestroy {
  data: Array<any> = [];
  displayedColumns: string[] = ['folio', 'cliente', 'fecha', 'total', 'estatus', 'detalle'];
  displayedColumnsFilters: string[] = ['filter-folio', 'filter-cliente', 'filter-fecha', 'filter-total', 'filter-estatus', 'filter-space'];
  filterValues: any = { folio: '', cliente: '', fecha: '', total: '', estatus: '' };
  dataSource = new MatTableDataSource<any>([]);
  totalItems = 0;
  @ViewChild(MatPaginator) paginator: MatPaginator | null = null;
  @ViewChild(MatSort) sort: MatSort | null = null;

  filteredData: Array<any> = [];
  ventaSeleccionada: any = null;

  // Entrega de Órdenes
  ventaAEntregar: any = null;
  estatusEntrega: number = 1;
  metodoPagoEntrega: string = 'efectivo';
  entregandoOrden: boolean = false;
  roleId: number = 0;

  // Registrar abonos desde listado
  ventaAbonar: any = null;
  abonosHistorial: any[] = [];
  montoAbonoLista: number = 0;
  metodoPagoAbonoLista: string = 'efectivo';

  // Facturación CFDI 4.0 (solo visible si Facturama está activo)
  facturacionHabilitada: boolean = false;
  catalogosSat: CatalogosSat = CATALOGOS_SAT_DEFAULT;
  ventaAFacturar: any = null;
  timbrandoVenta: boolean = false;
  facturaForm = {
    rfc: '',
    razon_social: '',
    codigo_postal: '',
    regimen_fiscal: '616',
    uso_cfdi: 'G03',
    forma_pago: '01',
    metodo_pago: 'PUE',
    email: '',
    guardar_en_cliente: true,
    enviar_correo: false
  };
  private configSub?: Subscription;

  constructor(
    private ventasService: VentasService,
    private comandasService: ComandasService,
    private printService: PrintService,
    private configService: ConfiguracionSistemaService,
    private facturacionService: FacturacionService,
    private router: Router
  ) {}

  ngOnInit(): void {
    const encTipo = localStorage.getItem('idTipo') || '';
    if (encTipo) {
      try {
        this.roleId = parseInt(CryptoJS.AES.decrypt(encTipo, environment.secretKey).toString(CryptoJS.enc.Utf8), 10) || 0;
      } catch {
        this.roleId = 0;
      }
    }
    this.configSub = this.configService.config$.subscribe(cfg => {
      this.facturacionHabilitada = !!cfg.facturacion_habilitada;
    });
    this.listarVentas();
    this.setupFilterPredicate();
  }

  ngOnDestroy(): void {
    this.configSub?.unsubscribe();
  }

  setupFilterPredicate(): void {
    this.dataSource.filterPredicate = (data: any, filter: string): boolean => {
      const searchTerms = JSON.parse(filter);
      
      const folioMatch = !searchTerms.folio || (data.folio || '').toLowerCase().includes(searchTerms.folio.toLowerCase());
      const clienteMatch = !searchTerms.cliente || (data.cliente || data.cliente_nombre || '').toLowerCase().includes(searchTerms.cliente.toLowerCase());
      const fechaMatch = !searchTerms.fecha || (data.fecha || '').toLowerCase().includes(searchTerms.fecha.toLowerCase());
      const totalMatch = !searchTerms.total || (data.total || '').toString().includes(searchTerms.total);
      const estatusMatch = !searchTerms.estatus || (data.estatus || '').toLowerCase().includes(searchTerms.estatus.toLowerCase());

      return folioMatch && clienteMatch && fechaMatch && totalMatch && estatusMatch;
    };
  }

  applyColumnFilter(column: string, value: string): void {
    this.filterValues[column] = value.trim().toLowerCase();
    this.dataSource.filter = JSON.stringify(this.filterValues);
    this.totalItems = this.dataSource.filteredData.length;
    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  editarVenta(id: number): void {
    this.router.navigate(['/panel/ventas/nueva'], { queryParams: { editVentaId: id } });
  }

  enviarOrdenACocina(venta: any): void {
    Swal.fire({
      title: `Enviar Orden #${venta.folio} a Cocina`,
      input: 'textarea',
      inputLabel: 'Nota para cocina (opcional)',
      inputValue: venta.notas || '',
      inputPlaceholder: 'Ej. Para entregar a las 3:00 PM, sin cebolla...',
      showCancelButton: true,
      confirmButtonColor: '#fd7e14',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Enviar a Cocina',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        this.comandasService.crearDesdeVenta(venta.id, result.value).subscribe({
          next: (res: any) => {
            if (res && res.success) {
              venta.comanda_enviada = true;
              venta.comanda_estatus = res.data?.estatus || 'pendiente';
              venta.comanda_folio = res.data?.folio || null;
              Swal.fire({
                icon: 'success',
                title: 'Enviada a cocina',
                text: res.message || 'La comanda ya aparece en el Monitor de Cocina.',
                showConfirmButton: false,
                timer: 1600
              });
            } else {
              Swal.fire('Atención', res?.message || 'No se pudo enviar la orden a cocina.', 'warning');
            }
          },
          error: (err) => {
            console.error('Error al enviar orden a cocina:', err);
            Swal.fire('Error', err.error?.message || 'No se pudo enviar la orden a cocina.', 'error');
          }
        });
      }
    });
  }

  getComandaEstatusLabel(estatus: string | null): string {
    switch (estatus) {
      case 'pendiente': return 'Cocina: Pendiente';
      case 'en_preparacion': return 'Cocina: Preparando';
      case 'listo': return 'Cocina: Lista';
      case 'entregado': return 'Cocina: Entregada';
      default: return 'En cocina';
    }
  }

  listarVentas(): void {
    this.ventasService.listarVentas().subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.data = res.data;
        } else if (Array.isArray(res)) {
          this.data = res;
        } else {
          this.data = [];
        }
        this.filteredData = [...this.data];
        this.dataSource.data = this.filteredData;
        this.dataSource.paginator = this.paginator;
        this.dataSource.sort = this.sort;
        this.totalItems = this.filteredData.length;
      },
      error: (err) => {
        console.error('Error al listar ventas:', err);
        this.data = [];
        this.filteredData = [...this.data];
        this.dataSource.data = this.filteredData;
        this.dataSource.paginator = this.paginator;
        this.dataSource.sort = this.sort;
        this.totalItems = this.filteredData.length;
      }
    });
  }

  onSearch(event: Event): void {
    const searchTerm = (event.target as HTMLInputElement).value.toLowerCase();
    this.filteredData = this.data.filter(item => {
      const clienteName = item.cliente || item.cliente_nombre || '';
      const folio = item.folio || '';
      return folio.toLowerCase().includes(searchTerm) ||
             clienteName.toLowerCase().includes(searchTerm) ||
             (item.fecha && item.fecha.toLowerCase().includes(searchTerm));
    });
    this.dataSource.data = this.filteredData;
    this.dataSource.paginator = this.paginator;
    this.totalItems = this.dataSource.filteredData.length;
  }

  verDetalle(id: number): void {
    this.ventasService.obtenerDetalleVenta(id).subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.ventaSeleccionada = res.data;
          const modalElement = document.getElementById('detalleVentaModal');
          if (modalElement) {
            const modal = bootstrap.Modal.getOrCreateInstance(modalElement);
            modal.show();
          }
        } else {
          Swal.fire('Error', 'No se pudo obtener el detalle de la venta.', 'error');
        }
      },
      error: (err) => {
        console.error('Error al obtener el detalle de la venta:', err);
        Swal.fire('Error', 'Hubo un error al comunicarse con el servidor.', 'error');
      }
    });
  }

  cancelarVenta(venta: any): void {
    const id = typeof venta === 'number' ? venta : venta?.id;
    if (!id) return;

    if (typeof venta === 'object' && venta?.facturada) {
      Swal.fire(
        'Venta con CFDI Vigente',
        'Esta venta ya cuenta con una factura timbrada ante el SAT. Cancela primero el CFDI en el módulo de Facturación antes de cancelar la venta.',
        'warning'
      );
      return;
    }

    const requiereSupervisor = typeof venta === 'object' && !!venta?.comanda_enviada && this.roleId !== 1 && this.roleId !== 2;

    if (requiereSupervisor) {
      Swal.fire({
        title: 'Cancelación con Autorización',
        html: `
          <p class="small text-muted mb-2">Esta venta está vinculada a una comanda. Se requiere autorización de Administrador o Supervisor.</p>
          <input id="swal-cancel-motivo" class="swal2-input" placeholder="Motivo de cancelación">
          <input id="swal-cancel-user" class="swal2-input" placeholder="Usuario Admin / Supervisor">
          <input id="swal-cancel-pass" type="password" class="swal2-input" placeholder="Contraseña">
        `,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Autorizar y Cancelar',
        cancelButtonText: 'Conservar',
        preConfirm: () => {
          const motivo = (document.getElementById('swal-cancel-motivo') as HTMLInputElement)?.value?.trim();
          const user = (document.getElementById('swal-cancel-user') as HTMLInputElement)?.value?.trim();
          const pass = (document.getElementById('swal-cancel-pass') as HTMLInputElement)?.value;
          if (!motivo) {
            Swal.showValidationMessage('Debe ingresar un motivo de cancelación.');
            return false;
          }
          if (!user || !pass) {
            Swal.showValidationMessage('Ingrese usuario y contraseña de autorización.');
            return false;
          }
          return { motivo, user, pass };
        }
      }).then((result) => {
        if (result.isConfirmed && result.value) {
          this.ejecutarCancelacionVenta(id, result.value.motivo, {
            autorizador_user: result.value.user,
            autorizador_password: result.value.pass
          });
        }
      });
      return;
    }

    Swal.fire({
      title: '¿Está seguro de cancelar esta venta?',
      text: 'Esta acción revertirá el inventario de todos los productos y componentes. Si fue cobrada en efectivo, el monto se descontará del saldo de caja.',
      input: 'text',
      inputPlaceholder: 'Escriba el motivo de la cancelación...',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, cancelar venta',
      cancelButtonText: 'No, conservar',
      inputValidator: (value) => {
        if (!value || !value.trim()) {
          return 'Debe ingresar un motivo para poder cancelar la venta.';
        }
        return null;
      }
    }).then((result) => {
      if (result.isConfirmed) {
        this.ejecutarCancelacionVenta(id, result.value);
      }
    });
  }

  private ejecutarCancelacionVenta(id: number, motivo: string, autorizacion?: { autorizador_user: string; autorizador_password: string }): void {
    this.ventasService.cancelarVenta(id, motivo, autorizacion).subscribe({
      next: (res: any) => {
        if (res && res.success) {
          Swal.fire({
            icon: 'success',
            title: 'Venta Cancelada',
            text: 'La venta ha sido cancelada e inventarios revertidos con éxito.',
            showConfirmButton: false,
            timer: 1500
          });
          const closeBtn = document.getElementById('closeDetalleVentaModalBtn');
          closeBtn?.click();
          this.listarVentas();
        } else {
          Swal.fire('Error', res.message || 'No se pudo cancelar la venta.', 'error');
        }
      },
      error: (err) => {
        console.error('Error al cancelar la venta:', err);
        const errMsg = err.error?.message || 'Hubo un error del servidor.';
        Swal.fire('Error', errMsg, 'error');
      }
    });
  }

  imprimirTicketCobro(orden: any): void {
    if (!orden || !orden.id) return;
    this.ventasService.obtenerDetalleVenta(orden.id).subscribe({
      next: (res: any) => {
        if (res && res.success && res.data) {
          const venta = res.data;
          const ticketData: TicketData = {
            folio: venta.folio,
            fecha: venta.fecha || new Date().toISOString(),
            cliente: venta.cliente ? venta.cliente.nombre : 'Cliente General',
            cajero: venta.user ? venta.user.name : 'Caja',
            canal: venta.canal_venta ? venta.canal_venta.nombre : (venta.canalVenta ? venta.canalVenta.nombre : 'Comedor'),
            metodo_pago: 'por cobrar',
            subtotal: Number(venta.subtotal) || 0,
            descuentos: Number(venta.descuentos) || 0,
            extras: Number(venta.extras) || 0,
            iva: Number(venta.iva) || 0,
            total: Number(venta.total) || 0,
            notas: venta.notas || undefined,
            productos: (venta.productos || []).map((prod: any) => ({
              nombre: prod.nombre,
              cantidad: Number(prod.pivot ? prod.pivot.cantidad : prod.cantidad) || 0,
              precio: Number(prod.pivot ? prod.pivot.precio : prod.precio) || 0,
              total: Number(prod.pivot ? prod.pivot.total : prod.total) || 0,
              promocion: prod.pivot ? prod.pivot.promocion : prod.promocion,
              notas: prod.pivot ? (prod.pivot.notas || null) : (prod.notas || null)
            }))
          };
          this.printService.imprimirTicketCobro(ticketData);
        } else {
          Swal.fire('Error', 'No se pudo obtener el detalle de la orden.', 'error');
        }
      },
      error: (err) => {
        console.error('Error al cargar detalle para precuenta:', err);
        Swal.fire('Error', 'No se pudo cargar la orden para imprimir.', 'error');
      }
    });
  }

  imprimirTicket(venta: any): void {
    if (!venta) return;
    try {
      const ticketData: TicketData = {
        folio: venta.folio,
        fecha: venta.fecha,
        cliente: venta.cliente ? venta.cliente.nombre : 'Cliente General',
        cajero: venta.user ? venta.user.name : 'N/A',
        canal: venta.canal_venta ? venta.canal_venta.nombre : (venta.canalVenta ? venta.canalVenta.nombre : 'Comedor'),
        metodo_pago: venta.metodo_pago || 'efectivo',
        subtotal: venta.subtotal,
        descuentos: venta.descuentos,
        extras: venta.extras,
        iva: venta.iva,
        total: venta.total,
        pago: null,
        cambio: null,
        pagos: Array.isArray(venta.pagos) && venta.pagos.length > 0 ? venta.pagos : undefined,
        notas: venta.notas || null,
        productos: (venta.productos || []).map((prod: any) => ({
          nombre: prod.nombre,
          cantidad: prod.pivot.cantidad,
          precio: prod.pivot.precio,
          total: prod.pivot.total,
          promocion: prod.pivot.promocion,
          notas: prod.pivot.notas || null
        }))
      };
      this.printService.imprimirTicket(ticketData);
    } catch (e) {
      console.error('Error al reimprimir ticket:', e);
      Swal.fire('Error', 'No se pudo generar el ticket para impresión.', 'error');
    }
  }

  imprimirComanda(venta: any): void {
    if (!venta) return;
    try {
      const ticketData: TicketData = {
        folio: venta.folio,
        fecha: venta.fecha,
        cliente: venta.cliente ? venta.cliente.nombre : 'Cliente General',
        cajero: venta.user ? venta.user.name : 'N/A',
        canal: venta.canal_venta ? venta.canal_venta.nombre : (venta.canalVenta ? venta.canalVenta.nombre : 'Comedor'),
        metodo_pago: venta.metodo_pago || 'efectivo',
        subtotal: venta.subtotal,
        descuentos: venta.descuentos,
        extras: venta.extras,
        iva: venta.iva,
        total: venta.total,
        pago: null,
        cambio: null,
        pagos: Array.isArray(venta.pagos) && venta.pagos.length > 0 ? venta.pagos : undefined,
        notas: venta.notas || null,
        productos: (venta.productos || []).map((prod: any) => ({
          nombre: prod.nombre,
          cantidad: prod.pivot.cantidad,
          precio: prod.pivot.precio,
          total: prod.pivot.total,
          promocion: prod.pivot.promocion,
          notas: prod.pivot.notas || null
        }))
      };
      this.printService.imprimirComanda(ticketData);
    } catch (e) {
      console.error('Error al reimprimir comanda:', e);
      Swal.fire('Error', 'No se pudo generar la comanda para impresión.', 'error');
    }
  }

  imprimirTicketCanal(venta: any): void {
    if (!venta) return;
    try {
      const ticketData: TicketData = {
        folio: venta.folio,
        fecha: venta.fecha,
        cliente: venta.cliente ? venta.cliente.nombre : 'Cliente General',
        cajero: venta.user ? venta.user.name : 'N/A',
        canal: venta.canal_venta ? venta.canal_venta.nombre : (venta.canalVenta ? venta.canalVenta.nombre : 'Comedor'),
        metodo_pago: venta.metodo_pago || 'efectivo',
        subtotal: venta.subtotal,
        descuentos: venta.descuentos,
        extras: venta.extras,
        iva: venta.iva,
        total: venta.total,
        pago: null,
        cambio: null,
        pagos: Array.isArray(venta.pagos) && venta.pagos.length > 0 ? venta.pagos : undefined,
        notas: venta.notas || null,
        canal_costo_tercero: venta.canal_costo_tercero || 0,
        canal_cargo_cliente: venta.canal_cargo_cliente || 0,
        descuenta_caja: venta.canal_venta ? (venta.canal_venta.descuenta_caja == 1 || venta.canal_venta.descuenta_caja === true) : false,
        productos: (venta.productos || []).map((prod: any) => ({
          nombre: prod.nombre,
          cantidad: prod.pivot.cantidad,
          precio: prod.pivot.precio,
          total: prod.pivot.total,
          promocion: prod.pivot.promocion,
          notas: prod.pivot.notas || null
        }))
      };
      this.printService.imprimirTicketCanal(ticketData);
    } catch (e) {
      console.error('Error al reimprimir ticket de canal:', e);
      Swal.fire('Error', 'No se pudo generar el ticket de canal para impresión.', 'error');
    }
  }

  abrirEntregarModal(venta: any): void {
    this.ventaAEntregar = venta;
    this.estatusEntrega = 1;
    this.metodoPagoEntrega = 'efectivo';
    
    const modalElement = document.getElementById('entregarOrdenModal');
    if (modalElement) {
      const modal = bootstrap.Modal.getOrCreateInstance(modalElement);
      modal.show();
    }
  }

  alCambiarEstatusEntrega(): void {
    if (this.estatusEntrega === 3) {
      this.metodoPagoEntrega = 'credito';
    } else {
      if (this.metodoPagoEntrega === 'credito') {
        this.metodoPagoEntrega = 'efectivo';
      }
    }
  }

  procesarEntrega(): void {
    if (!this.ventaAEntregar || this.entregandoOrden) return;

    const decryptedIdCaja = CryptoJS.AES.decrypt(localStorage.getItem('idCaja') || '', environment.secretKey).toString(CryptoJS.enc.Utf8);

    const payload = {
      estatus: this.estatusEntrega,
      metodo_pago: this.metodoPagoEntrega,
      idCaja: decryptedIdCaja ? parseInt(decryptedIdCaja) : null
    };

    this.entregandoOrden = true;

    this.ventasService.entregarOrden(this.ventaAEntregar.id, payload).subscribe({
      next: (res: any) => {
        this.entregandoOrden = false;
        Swal.fire('Éxito', 'La orden ha sido entregada y procesada correctamente.', 'success');
        const modalElement = document.getElementById('entregarOrdenModal');
        if (modalElement) {
          const modal = bootstrap.Modal.getInstance(modalElement);
          modal?.hide();
        }
        this.listarVentas();
        this.ventaAEntregar = null;
      },
      error: (err) => {
        this.entregandoOrden = false;
        console.error('Error al entregar orden:', err);
        Swal.fire('Error', err.error?.message || 'Error al procesar la entrega de la orden.', 'error');
      }
    });
  }

  abrirAbonoModal(venta: any): void {
    this.ventasService.obtenerDetalleVenta(venta.id).subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.ventaAbonar = res.data;
          this.abonosHistorial = res.data.abonos || [];
          const totalAbonado = this.abonosHistorial.reduce((sum, a) => sum + parseFloat(a.monto), 0);
          this.ventaAbonar.saldo_restante = Math.max(0, this.ventaAbonar.total - totalAbonado);
          this.montoAbonoLista = this.ventaAbonar.saldo_restante;
          this.metodoPagoAbonoLista = 'efectivo';

          const modalElement = document.getElementById('abonoVentaListaModal');
          if (modalElement) {
            const modal = bootstrap.Modal.getOrCreateInstance(modalElement);
            modal.show();
          }
        }
      },
      error: (err) => {
        console.error('Error al cargar detalle para abono:', err);
        Swal.fire('Error', 'No se pudieron cargar los datos de la venta.', 'error');
      }
    });
  }

  procesarAbonoLista(): void {
    if (!this.ventaAbonar) return;
    if (this.montoAbonoLista <= 0) {
      Swal.fire('Atención', 'El monto a abonar debe ser mayor a 0.', 'warning');
      return;
    }
    if (this.montoAbonoLista > this.ventaAbonar.saldo_restante) {
      Swal.fire('Atención', 'El monto supera el saldo pendiente.', 'warning');
      return;
    }

    const decryptedIdCaja = CryptoJS.AES.decrypt(localStorage.getItem('idCaja') || '', environment.secretKey).toString(CryptoJS.enc.Utf8);
    const idUsuario = CryptoJS.AES.decrypt(localStorage.getItem('idUsuario') || '', environment.secretKey).toString(CryptoJS.enc.Utf8);
    
    const payload = {
      monto: this.montoAbonoLista,
      metodo_pago: this.metodoPagoAbonoLista,
      idUser: parseInt(idUsuario),
      idCaja: decryptedIdCaja ? parseInt(decryptedIdCaja) : null
    };

    this.ventasService.registrarAbono(this.ventaAbonar.id, payload).subscribe({
      next: (res: any) => {
        Swal.fire('Éxito', 'Abono registrado correctamente.', 'success');
        const modalElement = document.getElementById('abonoVentaListaModal');
        if (modalElement) {
          const modal = bootstrap.Modal.getInstance(modalElement);
          modal?.hide();
        }
        this.listarVentas();
        this.ventaAbonar = null;
        this.montoAbonoLista = 0;
      },
      error: (err) => {
        console.error('Error al registrar abono:', err);
        Swal.fire('Error', err.error?.message || 'Error al registrar el abono.', 'error');
      }
    });
  }

  getMontoAbonado(abonos: any[]): number {
    if (!abonos) return 0;
    return abonos.reduce((sum, a) => sum + parseFloat(a.monto), 0);
  }

  liquidarCreditoVenta(venta: any): void {
    if (!venta) return;

    let saldoRestante = 0;
    if (venta.saldo_restante !== undefined) {
      saldoRestante = Number(venta.saldo_restante);
    } else if (venta.abonos) {
      saldoRestante = Math.max(0, Number(venta.total) - this.getMontoAbonado(venta.abonos));
    } else {
      saldoRestante = Number(venta.total);
    }

    if (saldoRestante <= 0) {
      Swal.fire('Información', 'Esta venta ya no tiene saldo pendiente por pagar.', 'info');
      return;
    }

    const formattedSaldo = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(saldoRestante);
    const clienteNombre = venta.cliente?.nombre || venta.cliente || venta.cliente_nombre || 'Cliente General';

    Swal.fire({
      title: '¿Liquidar Crédito Completo?',
      html: `
        <div class="text-start mb-3">
          <p class="mb-1"><strong>Folio:</strong> ${venta.folio || ('#' + venta.id)}</p>
          <p class="mb-1"><strong>Cliente:</strong> ${clienteNombre}</p>
          <p class="mb-2"><strong>Saldo a Liquidar:</strong> <span class="text-danger fw-bold fs-5">${formattedSaldo}</span></p>
          <label for="swal-metodo-pago-venta" class="form-label fw-semibold small mt-2">Seleccione el método de pago:</label>
          <select id="swal-metodo-pago-venta" class="form-select">
            <option value="efectivo" selected>Efectivo</option>
            <option value="tarjeta">Tarjeta (Débito/Crédito)</option>
            <option value="transferencia">Transferencia Bancaria</option>
          </select>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: '<i class="bi bi-check2-all me-1"></i> Sí, Liquidar Todo',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#198754',
      cancelButtonColor: '#6c757d',
      focusConfirm: false,
      preConfirm: () => {
        const select = document.getElementById('swal-metodo-pago-venta') as HTMLSelectElement;
        return select ? select.value : 'efectivo';
      }
    }).then((result) => {
      if (result.isConfirmed) {
        const metodoPago = result.value;
        const decryptedIdCaja = CryptoJS.AES.decrypt(localStorage.getItem('idCaja') || '', environment.secretKey).toString(CryptoJS.enc.Utf8);
        const idUsuario = CryptoJS.AES.decrypt(localStorage.getItem('idUsuario') || '', environment.secretKey).toString(CryptoJS.enc.Utf8);

        const payload = {
          monto: saldoRestante,
          metodo_pago: metodoPago,
          idUser: parseInt(idUsuario) || 1,
          idCaja: decryptedIdCaja ? parseInt(decryptedIdCaja) : null
        };

        this.ventasService.registrarAbono(venta.id, payload).subscribe({
          next: (res: any) => {
            Swal.fire({
              icon: 'success',
              title: '¡Crédito Liquidado!',
              text: `Se liquidó el total de ${formattedSaldo} exitosamente. La venta ahora está completada.`,
              showConfirmButton: false,
              timer: 2000
            });

            const closeBtn = document.getElementById('closeDetalleVentaModalBtn');
            closeBtn?.click();

            this.listarVentas();
          },
          error: (err) => {
            console.error('Error al liquidar crédito:', err);
            const errMsg = err.error?.message || 'Error al liquidar el crédito.';
            Swal.fire('Error', errMsg, 'error');
          }
        });
      }
    });
  }

  // =========================================================
  // FACTURACIÓN CFDI 4.0 (INDIVIDUAL DESDE VENTAS)
  // =========================================================

  private mapFormaPagoDesdeVenta(metodo?: string, pagos?: any[]): string {
    let m = (metodo || '').toLowerCase();
    if (m === 'mixto' && Array.isArray(pagos) && pagos.length > 0) {
      const mayor = [...pagos].sort((a: any, b: any) => (Number(b.monto) || 0) - (Number(a.monto) || 0))[0];
      m = (mayor?.metodo_pago || 'efectivo').toLowerCase();
    }
    if (m.includes('transfer')) return '03';
    if (m.includes('tarjeta')) return '04';
    if (m.includes('cheque')) return '02';
    if (m.includes('credito') || m.includes('crédito')) return '99';
    return '01';
  }

  abrirModalFacturar(venta: any): void {
    if (!this.facturacionHabilitada || !venta?.id) return;

    this.ventasService.obtenerDetalleVenta(venta.id).subscribe({
      next: (res: any) => {
        if (!res || !res.success || !res.data) {
          Swal.fire('Error', 'No se pudo cargar el detalle de la venta.', 'error');
          return;
        }
        const v = res.data;
        if (v.facturada) {
          Swal.fire('Ya facturada', 'Esta venta ya cuenta con un CFDI vigente.', 'info');
          return;
        }
        this.ventaAFacturar = v;
        const cli = v.cliente || {};
        const esCredito = Number(v.estatus) === 3;
        const metodo = esCredito ? 'PPD' : 'PUE';
        const forma = esCredito ? '99' : this.mapFormaPagoDesdeVenta(v.metodo_pago, v.pagos);
        const emailCli = cli.email || cli.correo || '';

        this.facturaForm = {
          rfc: (cli.rfc || '').toUpperCase(),
          razon_social: (cli.razon_social || (cli.id && Number(cli.id) !== 1 ? cli.nombre : '') || '').toUpperCase(),
          codigo_postal: cli.codigo_postal || '',
          regimen_fiscal: cli.regimen_fiscal || '612',
          uso_cfdi: cli.uso_cfdi || 'G03',
          forma_pago: forma,
          metodo_pago: metodo,
          email: emailCli,
          guardar_en_cliente: !!(cli.id && Number(cli.id) !== 1),
          enviar_correo: !!emailCli
        };

        // Si estaba abierto el modal de detalle, cerrarlo antes de abrir el de facturación
        const detEl = document.getElementById('detalleVentaModal');
        const detInst = detEl ? bootstrap.Modal.getInstance(detEl) : null;
        const abrirFact = () => {
          const el = document.getElementById('facturarVentaModal');
          if (el) {
            bootstrap.Modal.getOrCreateInstance(el).show();
          }
        };
        if (detInst && detEl?.classList.contains('show')) {
          detInst.hide();
          setTimeout(abrirFact, 220);
        } else {
          abrirFact();
        }
      },
      error: () => {
        Swal.fire('Error', 'No se pudo obtener la información de la venta.', 'error');
      }
    });
  }

  onMetodoPagoCfdiChange(): void {
    if (this.facturaForm.metodo_pago === 'PPD') {
      this.facturaForm.forma_pago = '99';
    } else if (this.facturaForm.forma_pago === '99') {
      this.facturaForm.forma_pago = '01';
    }
  }

  timbrarVentaActual(): void {
    if (!this.ventaAFacturar?.id) return;

    const rfc = this.facturaForm.rfc.trim().toUpperCase();
    const razon = this.facturaForm.razon_social.trim().toUpperCase();
    const cp = this.facturaForm.codigo_postal.trim();

    if (rfc.length < 12 || rfc.length > 13) {
      Swal.fire('RFC inválido', 'El RFC debe tener 12 caracteres (Persona Moral) o 13 caracteres (Persona Física).', 'warning');
      return;
    }
    if (!razon) {
      Swal.fire('Atención', 'Captura el Nombre o Razón Social del receptor (sin régimen societario).', 'warning');
      return;
    }
    if (!/^\d{5}$/.test(cp)) {
      Swal.fire('Código Postal inválido', 'El Código Postal fiscal del receptor debe tener exactamente 5 dígitos.', 'warning');
      return;
    }

    this.timbrandoVenta = true;
    const payload = {
      rfc,
      razon_social: razon,
      codigo_postal: cp,
      regimen_fiscal: this.facturaForm.regimen_fiscal,
      uso_cfdi: this.facturaForm.uso_cfdi,
      forma_pago: this.facturaForm.forma_pago,
      metodo_pago: this.facturaForm.metodo_pago,
      email: this.facturaForm.email.trim() || null,
      guardar_en_cliente: this.facturaForm.guardar_en_cliente,
      enviar_correo: this.facturaForm.enviar_correo && !!this.facturaForm.email.trim()
    };

    this.facturacionService.timbrarVenta(this.ventaAFacturar.id, payload).subscribe({
      next: (res: any) => {
        this.timbrandoVenta = false;
        if (res && res.success) {
          const el = document.getElementById('facturarVentaModal');
          if (el) bootstrap.Modal.getInstance(el)?.hide();
          this.listarVentas();

          const factura = res.data;
          Swal.fire({
            icon: 'success',
            title: 'CFDI 4.0 Timbrado',
            html: `
              <div class="text-start small">
                <p class="mb-1"><strong>UUID:</strong> <code>${factura?.uuid || 'Generado'}</code></p>
                <p class="mb-1"><strong>Receptor:</strong> ${factura?.nombre_receptor || razon} (${rfc})</p>
                <p class="mb-0"><strong>Total:</strong> ${new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(factura?.total || this.ventaAFacturar.total))}</p>
              </div>
            `,
            showDenyButton: true,
            showCancelButton: true,
            confirmButtonText: '<i class="bi bi-file-earmark-pdf me-1"></i> Descargar PDF',
            denyButtonText: '<i class="bi bi-filetype-xml me-1"></i> Descargar XML',
            cancelButtonText: 'Cerrar',
            confirmButtonColor: '#dc3545',
            denyButtonColor: '#0d6efd'
          }).then((act) => {
            if (act.isConfirmed && factura?.id) {
              this.descargarCfdi(factura.id, factura.uuid, 'pdf');
            } else if (act.isDenied && factura?.id) {
              this.descargarCfdi(factura.id, factura.uuid, 'xml');
            }
          });
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo timbrar la factura.', 'warning');
        }
      },
      error: (err) => {
        this.timbrandoVenta = false;
        Swal.fire('Error al timbrar', err?.error?.message || 'Error al timbrar la factura con Facturama.', 'error');
      }
    });
  }

  descargarCfdi(facturaId: number, uuid: string | null, formato: 'pdf' | 'xml'): void {
    if (!facturaId) return;
    this.facturacionService.descargarArchivo(facturaId, formato).subscribe({
      next: (blob: Blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `CFDI_${uuid || ('F' + facturaId)}.${formato}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      },
      error: async (err) => {
        const msg = await this.facturacionService.leerErrorBlob(err, `No se pudo descargar el ${formato.toUpperCase()}.`);
        Swal.fire('Error', msg, 'error');
      }
    });
  }
}
