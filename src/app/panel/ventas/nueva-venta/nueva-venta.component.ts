import { Component, OnInit } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { MatTableDataSource } from '@angular/material/table';
import CryptoJS from 'crypto-js';
import Swal from 'sweetalert2';
import { ProductosService } from '../../../services/productos.service';
import { ClientesService } from '../../../services/clientes.service';
import { VentasService } from '../../../services/ventas.service';
import { PreciosService } from '../../../services/precios.service';
import { environment } from '../../../../environments/environment';
import { SucursalesService } from '../../../services/sucursales.service';
import { PrintService } from '../../../services/print.service';

@Component({
  selector: 'app-nueva-venta',
  templateUrl: './nueva-venta.component.html',
  styleUrl: './nueva-venta.component.css'
})
export class NuevaVentaComponent implements OnInit {
  idProducto: any = null;
  productos: any[] = [];
  clientes: any[] = [];
  idVentaEditando: number | null = null;
  folioEditando: string | null = null;
  dataSource = new MatTableDataSource<any>([]);
  displayedColumns: string[] = ['producto', 'codigo', 'cantidad', 'unidad_medida', 'precio', 'iva', 'subtotal', 'total', 'eliminar'];
  totalItems = 0;
  subtotal: number = 0;
  descuentos: number = 0;
  extras: number = 0;
  iva: number = 0;
  total: number = 0;
  idSucursal: any = 0;
  idCliente: any = null;
  idCanalVenta: number | null = null;
  notasVenta: string = '';
  precioProd: number = 0;
  cargandoPrecio: boolean = false;
  guardandoVenta: boolean = false;
  manejaIva: boolean = false;
  calculaIvaPos: boolean = false;
  metodoPago: string = 'efectivo';
  estatusVenta: number = 1; // 1=Completada, 2=Orden, 3=Crédito
  fechaVenta: string = '';
  private ordenPendientePorCargar: any = null;
  private productosCargados: boolean = false;

  constructor(
    private productoService: ProductosService,
    private clientesService: ClientesService,
    private ventasService: VentasService,
    private preciosService: PreciosService,
    private router: Router,
    private sucursalesService: SucursalesService,
    private printService: PrintService,
    private route: ActivatedRoute
  ) {
    this.idSucursal = localStorage.getItem('idSucursal');
    this.manejaIva = localStorage.getItem('manejaIva') === '1';
    this.calculaIvaPos = this.manejaIva && localStorage.getItem('calculaIvaPos') === '1';

    const tzoffset = (new Date()).getTimezoneOffset() * 60000;
    this.fechaVenta = (new Date(Date.now() - tzoffset)).toISOString().slice(0, 16);
  }

  ngOnInit(): void {
    this.cargarConfiguracionSucursalLuegoProductos();
    this.listarClientes();

    this.route.queryParams.subscribe(params => {
      const editVentaId = params['editVentaId'];
      if (editVentaId) {
        this.idVentaEditando = parseInt(editVentaId);
        this.cargarOrdenParaEditar(this.idVentaEditando);
      }
    });
  }

  cargarConfiguracionSucursalLuegoProductos(): void {
    this.sucursalesService.getSucursalesByUsuario().subscribe({
      next: (res: any) => {
        if (res && res.success) {
          const userSucursales = res.data || [];
          const activeId = localStorage.getItem('idSucursal');
          if (activeId) {
            const activeSuc = userSucursales.find((s: any) => s.idSucursal.toString() === activeId);
            if (activeSuc) {
              localStorage.setItem('sucursal', activeSuc.sucursal);
              localStorage.setItem('direccionSucursal', activeSuc.direccion || '');
              localStorage.setItem('telefonoSucursal', activeSuc.telefono || '');
              localStorage.setItem('manejaIva', (activeSuc.manejaIva ?? 0).toString());
              localStorage.setItem('calculaIvaPos', (activeSuc.calculaIvaPos ?? 0).toString());
              localStorage.setItem('imprimeTicket', (activeSuc.imprimeTicket ?? 1).toString());
              localStorage.setItem('bloqueoStock', activeSuc.bloqueoStock || 'estricto');
              
              this.manejaIva = activeSuc.manejaIva === 1 || activeSuc.manejaIva === true;
              this.calculaIvaPos = this.manejaIva && (activeSuc.calculaIvaPos === 1 || activeSuc.calculaIvaPos === true);
            }
          }
        }
        this.listarProductos();
      },
      error: (err) => {
        console.error('Error al sincronizar sucursal en nueva-venta:', err);
        this.listarProductos();
      }
    });
  }

  listarProductos(): void {
    this.productoService.listarProductos().subscribe({
      next: (data: any) => {
        const rawProducts = data.data || [];
        this.productos = rawProducts
          .filter((producto: any) => producto.se_vende === true || producto.se_vende === 1)
          .map((producto: any) => ({
            ...producto,
            aplica_iva: !!producto.aplica_iva,
            iva_incluido: producto.iva_incluido !== false && producto.iva_incluido !== 0,
            porcentaje_iva: producto.porcentaje_iva !== null && producto.porcentaje_iva !== undefined ? Number(producto.porcentaje_iva) : 16,
            iva: (this.manejaIva && this.calculaIvaPos && producto.aplica_iva) ? (Number(producto.porcentaje_iva ?? 16)) : 0,
            disabled: this.isDisabled(producto)
          }));
        this.productosCargados = true;
        if (this.ordenPendientePorCargar) {
          const ord = this.ordenPendientePorCargar;
          this.ordenPendientePorCargar = null;
          this.aplicarOrdenCargada(ord);
        }
      },
      error: (err) => {
        console.log(err);
        this.productosCargados = true;
        if (this.ordenPendientePorCargar) {
          const ord = this.ordenPendientePorCargar;
          this.ordenPendientePorCargar = null;
          this.aplicarOrdenCargada(ord);
        }
      }
    });
  }

  listarClientes(): void {
    this.clientesService.listarClientes().subscribe({
      next: (data: any) => {
        this.clientes = data || [];
        if (!this.idVentaEditando) {
          const defaultClient = this.clientes.find(c => c.nombre.toLowerCase().includes('público general') || c.nombre.toLowerCase().includes('general'));
          if (defaultClient) {
            this.idCliente = defaultClient.id;
          }
        }
      },
      error: (err) => {
        console.log(err);
      }
    });
  }

  cargarOrdenParaEditar(id: number): void {
    this.ventasService.obtenerDetalleVenta(id).subscribe({
      next: (res: any) => {
        if (res && res.success && res.data) {
          if (this.productosCargados) {
            this.aplicarOrdenCargada(res.data);
          } else {
            this.ordenPendientePorCargar = res.data;
          }
        }
      },
      error: (err) => {
        console.error('Error al cargar la orden de venta:', err);
        Swal.fire('Error', 'No se pudo cargar el detalle de la orden de venta.', 'error');
      }
    });
  }

  private aplicarOrdenCargada(venta: any): void {
    this.idCliente = venta.idCliente;
    this.idCanalVenta = venta.idCanalVenta ? Number(venta.idCanalVenta) : null;
    this.notasVenta = venta.notas || '';
    this.descuentos = parseFloat(venta.descuentos) || 0;
    this.extras = parseFloat(venta.extras) || 0;
    this.estatusVenta = venta.estatus;
    this.metodoPago = venta.metodo_pago || 'efectivo';
    this.folioEditando = venta.folio;
    if (venta.fecha) {
      this.fechaVenta = venta.fecha.replace(' ', 'T').substring(0, 16);
    }

    if (venta.productos && Array.isArray(venta.productos)) {
      this.dataSource.data = venta.productos.map((prod: any) => {
        const precio = parseFloat(prod.pivot.precio) || 0;
        const cantidad = parseFloat(prod.pivot.cantidad) || 0;
        const prodRef = this.productos.find((p: any) => Number(p.id) === Number(prod.id));
        const aplicaIva = prod.pivot.aplica_iva !== null && prod.pivot.aplica_iva !== undefined
          ? Boolean(prod.pivot.aplica_iva)
          : Boolean(prodRef?.aplica_iva);
        const ivaIncluido = prod.pivot.iva_incluido !== null && prod.pivot.iva_incluido !== undefined
          ? Boolean(prod.pivot.iva_incluido)
          : (prodRef?.iva_incluido !== undefined ? Boolean(prodRef.iva_incluido) : true);
        const pctIva = prod.pivot.porcentaje_iva !== null && prod.pivot.porcentaje_iva !== undefined
          ? parseFloat(prod.pivot.porcentaje_iva)
          : (prodRef?.porcentaje_iva !== undefined && prodRef?.porcentaje_iva !== null ? Number(prodRef.porcentaje_iva) : 16);
        const ivaVal = (this.manejaIva && this.calculaIvaPos && aplicaIva) ? pctIva : 0;

        const row: any = {
          id: prod.id,
          nombre: prod.nombre,
          codigo: prod.codigo,
          unidad_medida: prod.unidad_medida,
          cantidad: cantidad,
          precio: precio,
          promocion: prod.pivot.promocion || '',
          aplica_iva: aplicaIva,
          iva_incluido: ivaIncluido,
          porcentaje_iva: pctIva,
          iva: ivaVal,
          subtotal: 0,
          total: 0,
          iva_monto: 0
        };
        this.aplicarCalculoLinea(row);
        return row;
      });
      this.totalItems = this.dataSource.data.length;
      this.recalcularTodo();
    }
  }

  onProductoChange(): void {
    if (this.idProducto) {
      const prodLocal = this.productos.find((p: any) => p.id == this.idProducto);
      this.precioProd = Number(prodLocal?.precio_sucursal) || 0;
      this.cargandoPrecio = true;
      this.preciosService.obtenerPrecioBase(this.idProducto, this.idSucursal).subscribe({
        next: (data: any) => {
          this.cargandoPrecio = false;
          if (data && data.precio_base !== null && data.precio_base !== undefined) {
            this.precioProd = Number(data.precio_base) || 0;
          }
        },
        error: (err) => {
          this.cargandoPrecio = false;
          console.log('Error al obtener el precio base:', err);
        }
      });
    } else {
      this.precioProd = 0;
      this.cargandoPrecio = false;
    }
  }

  customSearch(term: string, item: any) {
    term = term.toLowerCase();
    const codigoMatch = item.codigo && item.codigo.toLowerCase().includes(term);
    const nombreMatch = item.nombre.toLowerCase().includes(term);
    return nombreMatch || codigoMatch;
  }

  agregarProducto() {
    if (!this.idProducto) return;

    const productoExistente = this.dataSource.data.find(prod => prod.id == this.idProducto);
    if (productoExistente) {
      productoExistente.cantidad = (Number(productoExistente.cantidad) || 0) + 1;
      this.calcularTotales(productoExistente);
      this.idProducto = null;
      this.precioProd = 0;
      return;
    }

    const producto = this.productos.find((prod) => prod.id == this.idProducto);
    if (producto) {
      const precio = Number(this.precioProd) || 0;
      const aplicaIva = !!producto.aplica_iva;
      const ivaIncluido = producto.iva_incluido !== false;
      const pctIva = Number(producto.porcentaje_iva ?? 16);
      const ivaVal = (this.manejaIva && this.calculaIvaPos && aplicaIva) ? pctIva : 0;

      const prodObj: any = {
        ...producto,
        cantidad: 1,
        precio: precio,
        aplica_iva: aplicaIva,
        iva_incluido: ivaIncluido,
        porcentaje_iva: pctIva,
        iva: ivaVal,
        subtotal: 0,
        total: 0,
        iva_monto: 0
      };
      this.aplicarCalculoLinea(prodObj);

      this.dataSource.data = [...this.dataSource.data, prodObj];
      this.totalItems = this.dataSource.data.length;

      this.recalcularTodo();
      this.idProducto = null;
      this.precioProd = 0;
    }
  }

  eliminarProducto(index: number) {
    const currentData = [...this.dataSource.data];
    currentData.splice(index, 1);
    this.dataSource.data = currentData;
    this.totalItems = this.dataSource.data.length;
    this.recalcularTodo();
  }

  private aplicarCalculoLinea(producto: any): void {
    const cantidad = Number(producto.cantidad) || 0;
    const precio = Number(producto.precio) || 0;
    const bruto = cantidad * precio;
    const ivaPct = Number(producto.iva) || 0;
    const incluido = producto.iva_incluido !== false;

    if (this.manejaIva && this.calculaIvaPos && ivaPct > 0) {
      const tasa = ivaPct / 100;
      if (incluido) {
        const base = bruto / (1 + tasa);
        producto.subtotal = Math.round(base * 100) / 100;
        producto.iva_monto = Math.round((bruto - base) * 100) / 100;
        producto.total = Math.round(bruto * 100) / 100;
      } else {
        const ivaM = bruto * tasa;
        producto.subtotal = Math.round(bruto * 100) / 100;
        producto.iva_monto = Math.round(ivaM * 100) / 100;
        producto.total = Math.round((bruto + ivaM) * 100) / 100;
      }
    } else {
      producto.subtotal = Math.round(bruto * 100) / 100;
      producto.iva_monto = 0;
      producto.total = Math.round(bruto * 100) / 100;
    }
  }

  calcularTotales(producto: any) {
    this.aplicarCalculoLinea(producto);
    this.recalcularTodo();
  }

  alCambiarMetodoPago(): void {
    if (this.metodoPago === 'credito') {
      this.estatusVenta = 3;
    } else {
      if (this.estatusVenta === 3) {
        this.estatusVenta = 1;
      }
    }
  }

  alCambiarEstatusVenta(): void {
    if (this.estatusVenta === 3) {
      this.metodoPago = 'credito';
    } else {
      if (this.metodoPago === 'credito') {
        this.metodoPago = 'efectivo';
      }
    }
  }

  recalcularTodo() {
    let sumSub = 0;
    let sumIva = 0;
    let sumTot = 0;
    this.dataSource.data.forEach((prod: any) => {
      this.aplicarCalculoLinea(prod);
      sumSub += Number(prod.subtotal) || 0;
      sumIva += Number(prod.iva_monto) || 0;
      sumTot += Number(prod.total) || 0;
    });
    this.subtotal = Math.round(sumSub * 100) / 100;
    this.iva = Math.round(sumIva * 100) / 100;
    this.total = Math.round(Math.max(0, sumTot - (Number(this.descuentos) || 0) + (Number(this.extras) || 0)) * 100) / 100;
  }

  guardarVenta() {
    if (this.guardandoVenta) return;
    if (!this.idCliente) {
      Swal.fire({
        icon: 'warning',
        title: 'Seleccione un cliente',
        text: 'Debe seleccionar un cliente antes de guardar.'
      });
      return;
    }
    if (this.dataSource.data.length === 0) {
      Swal.fire({
        icon: 'warning',
        title: 'Venta vacía',
        text: 'Debe agregar al menos un producto a la venta.'
      });
      return;
    }

    const filaInvalida = this.dataSource.data.find((it: any) => !(Number(it.cantidad) > 0) || Number(it.precio) < 0 || isNaN(Number(it.precio)));
    if (filaInvalida) {
      Swal.fire('Atención', `Verifica la cantidad y el precio de "${filaInvalida.nombre}".`, 'warning');
      return;
    }

    // Validaciones para Crédito
    if (this.estatusVenta === 3 || this.metodoPago === 'credito') {
      const client = this.clientes.find(c => c.id == this.idCliente);
      if (!client || client.id === 1) { // 1 = Cliente General/Público General
        Swal.fire('Atención', 'Se requiere un cliente registrado para realizar una venta a crédito.', 'warning');
        return;
      }
      if (this.total > client.credito_disponible) {
        Swal.fire('Límite Excedido', `La venta de ${this.total} excede el crédito disponible del cliente (${client.credito_disponible}).`, 'error');
        return;
      }
    }

    let idUsuario = '1';
    try {
      const encryptedUser = localStorage.getItem('idUsuario');
      if (encryptedUser) {
        idUsuario = CryptoJS.AES.decrypt(encryptedUser, environment.secretKey).toString(CryptoJS.enc.Utf8);
      }
    } catch (e) {
      console.error('Error decrypting user id', e);
    }

    let idCaja = null;
    try {
      const encryptedCaja = localStorage.getItem('idCaja');
      if (encryptedCaja) {
        idCaja = CryptoJS.AES.decrypt(encryptedCaja, environment.secretKey).toString(CryptoJS.enc.Utf8);
      }
    } catch (e) {
      console.error('Error decrypting caja id', e);
    }

    const fechaCompleta = this.fechaVenta ? this.fechaVenta.replace('T', ' ') + ':00' : null;

    const dataVenta: any = {
      idUser: parseInt(idUsuario) || 1,
      idCliente: this.idCliente,
      idCanalVenta: this.idCanalVenta || null,
      subTotal: this.subtotal,
      total: this.total,
      iva: this.iva,
      idSucursal: parseInt(this.idSucursal) || 1,
      idCaja: idCaja ? parseInt(idCaja) : null,
      metodo_pago: this.metodoPago,
      estatus: this.estatusVenta,
      fecha: fechaCompleta,
      descuentos: Number(this.descuentos) || 0,
      extras: Number(this.extras) || 0,
      notas: this.notasVenta || null,
      productos: this.dataSource.data.map(item => ({
        idProducto: item.id,
        cantidad: item.cantidad,
        precio: item.precio,
        promocion: item.promocion || '',
        total: (Number(item.cantidad) || 0) * (Number(item.precio) || 0),
        aplica_iva: !!item.aplica_iva,
        iva_incluido: item.iva_incluido !== false,
        porcentaje_iva: Number(item.porcentaje_iva ?? 16),
        iva_monto: Number(item.iva_monto || 0)
      }))
    };

    const requestObservable = this.idVentaEditando
      ? this.ventasService.actualizarVenta(this.idVentaEditando, dataVenta)
      : this.ventasService.registrarVenta(dataVenta);

    this.guardandoVenta = true;

    requestObservable.subscribe({
      next: (res: any) => {
        this.guardandoVenta = false;
        const titleMsg = this.idVentaEditando ? 'Venta actualizada' : 'Venta registrada';
        const textMsg = this.idVentaEditando ? 'La venta se ha modificado correctamente.' : 'La venta se ha guardado correctamente.';
        Swal.fire({
          icon: 'success',
          title: titleMsg,
          text: textMsg,
          showConfirmButton: false,
          timer: 1500
        });

        this.router.navigate(['/panel/ventas']);
      },
      error: (err) => {
        this.guardandoVenta = false;
        console.error('Error al registrar venta:', err);
        const mensajeError = err.error?.message || 'Hubo un error al registrar la venta. Por favor, intente de nuevo.';
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text: mensajeError
        });
      }
    });
  }

  isDisabled(item: any): boolean {
    if (typeof window === 'undefined') return false;
    const bloqueo = localStorage.getItem('bloqueoStock') || 'estricto';

    if (bloqueo === 'desactivado') {
      return false;
    }

    if (bloqueo === 'directo') {
      if (item.inventariar && !item.tiene_componentes) {
        return (item.stock_disponible || 0) < 1;
      }
      return false;
    }

    // estricto
    if (item.inventariar || item.tiene_componentes) {
      return (item.stock_disponible || 0) < 1;
    }
    return false;
  }
}
