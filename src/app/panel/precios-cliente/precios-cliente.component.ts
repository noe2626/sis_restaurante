import { Component, OnInit, ViewChild, Inject, PLATFORM_ID } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatPaginator } from '@angular/material/paginator';
import { MatTableDataSource } from '@angular/material/table';
import { PreciosClienteService } from '../../services/precios-cliente.service';
import { ClientesService } from '../../services/clientes.service';
import { ProductosService } from '../../services/productos.service';
import { CategoriasService, CategoriaProducto } from '../../services/categorias.service';
import { SucursalesService } from '../../services/sucursales.service';
import { isPlatformBrowser } from '@angular/common';
import CryptoJS from 'crypto-js';
import { environment } from '../../../environments/environment';
import Swal from 'sweetalert2';

export type EstadoTarifaCliente = 'vigente' | 'programada' | 'vencida' | 'pausada';

@Component({
  selector: 'app-precios-cliente',
  templateUrl: './precios-cliente.component.html',
  styleUrl: './precios-cliente.component.css'
})
export class PreciosClienteComponent implements OnInit {
  data: Array<any> = [];
  displayedColumns: string[] = ['cliente', 'aplica', 'sucursal', 'ajuste', 'referencia', 'vigencia', 'estado', 'modificar', 'eliminar'];
  dataSource = new MatTableDataSource<any>([]);
  totalItems = 0;
  @ViewChild(MatPaginator) paginator: MatPaginator | null = null;
  formPrecio: FormGroup;

  clientes: Array<any> = [];
  productos: Array<any> = [];
  categorias: CategoriaProducto[] = [];
  sucursales: Array<any> = [];
  filteredData: Array<any> = [];

  terminoBusqueda: string = '';
  filtroClienteId: number | null = null;
  filtroEstado: 'todas' | EstadoTarifaCliente = 'todas';

  precioBasePreview: number | null = null;
  cargandoPrecioBase: boolean = false;
  guardando: boolean = false;

  roleId: number = 0;
  idSucursal: number = 0;

  constructor(
    private preciosClienteService: PreciosClienteService,
    private clientesService: ClientesService,
    private productosService: ProductosService,
    private categoriasService: CategoriasService,
    private sucursalesService: SucursalesService,
    private fb: FormBuilder,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    this.formPrecio = this.fb.group({
      id: [null],
      idCliente: [null, Validators.required],
      alcance: ['producto', Validators.required],
      idProducto: [null],
      idCategoria: [null],
      idSucursal: [0],
      tipo_ajuste: ['descuento_porcentaje', Validators.required],
      valor_ajuste: [null, [Validators.required, Validators.min(0)]],
      cantidad_minima: [null],
      sin_vigencia: [true],
      fecha_inicio: [null],
      fecha_fin: [null],
      notas: [''],
      activo: [true]
    });
  }

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.idSucursal = parseInt(localStorage.getItem('idSucursal') || '0', 10);
      const encryptedIdTipo = localStorage.getItem('idTipo') || '';
      if (encryptedIdTipo) {
        try {
          this.roleId = parseInt(CryptoJS.AES.decrypt(encryptedIdTipo, environment.secretKey).toString(CryptoJS.enc.Utf8), 10);
        } catch (e) {
          console.error('Error decrypting role in precios cliente:', e);
        }
      }
    }

    this.listarPreciosCliente();
    this.listarClientes();
    this.listarProductos();
    this.listarCategorias();
    this.listarSucursales();
    this.actualizarValidadoresFormulario();
  }

  private getHoyLocalISO(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  getEstadoTarifa(item: any): EstadoTarifaCliente {
    const activa = item.activo === 1 || item.activo === true;
    if (!activa) return 'pausada';
    if (item.sin_vigencia === 1 || item.sin_vigencia === true || item.sin_vigencia === undefined) return 'vigente';
    const hoy = this.getHoyLocalISO();
    const ini = item.fecha_inicio ? String(item.fecha_inicio).slice(0, 10) : '';
    const fin = item.fecha_fin ? String(item.fecha_fin).slice(0, 10) : '';
    if (ini && ini > hoy) return 'programada';
    if (fin && fin < hoy) return 'vencida';
    return 'vigente';
  }

  getConteoEstado(estado: 'todas' | EstadoTarifaCliente): number {
    if (estado === 'todas') return this.data.length;
    return this.data.filter(i => this.getEstadoTarifa(i) === estado).length;
  }

  setFiltroEstado(estado: 'todas' | EstadoTarifaCliente): void {
    this.filtroEstado = estado;
    this.aplicarFiltrosTabla();
  }

  onFiltroClienteChange(): void {
    this.aplicarFiltrosTabla();
  }

  onSearch(event: Event): void {
    this.terminoBusqueda = (event.target as HTMLInputElement).value.trim().toLowerCase();
    this.aplicarFiltrosTabla();
  }

  private aplicarFiltrosTabla(): void {
    const term = this.terminoBusqueda;
    this.filteredData = this.data.filter(item => {
      if (this.filtroEstado !== 'todas' && this.getEstadoTarifa(item) !== this.filtroEstado) {
        return false;
      }
      if (this.filtroClienteId && Number(item.idCliente) !== Number(this.filtroClienteId)) {
        return false;
      }
      if (!term) return true;
      const cli = (item.cliente?.nombre || '').toLowerCase();
      const prod = (item.producto?.nombre || '').toLowerCase();
      const cat = (item.categoria?.nombre || '').toLowerCase();
      const nota = (item.notas || '').toLowerCase();
      return cli.includes(term) || prod.includes(term) || cat.includes(term) || nota.includes(term);
    });
    this.dataSource.data = this.filteredData;
    this.dataSource.paginator = this.paginator;
    this.totalItems = this.filteredData.length;
  }

  customSearch(term: string, item: any) {
    term = term.toLowerCase();
    const codigoMatch = item.codigo && item.codigo.toLowerCase().includes(term);
    const nombreMatch = item.nombre && item.nombre.toLowerCase().includes(term);
    return nombreMatch || codigoMatch;
  }

  setAlcance(alcance: 'producto' | 'categoria' | 'todo'): void {
    this.formPrecio.get('alcance')?.setValue(alcance);
    if (alcance !== 'producto') {
      this.formPrecio.get('idProducto')?.setValue(null);
      this.precioBasePreview = null;
    }
    if (alcance !== 'categoria') {
      this.formPrecio.get('idCategoria')?.setValue(null);
    }
    if (alcance === 'todo' && this.formPrecio.get('tipo_ajuste')?.value === 'fijo') {
      this.formPrecio.get('tipo_ajuste')?.setValue('descuento_porcentaje');
    }
    this.actualizarValidadoresFormulario();
  }

  onProductoOSucursalChange(): void {
    const raw = this.formPrecio.getRawValue();
    if (raw.alcance !== 'producto' || !raw.idProducto) {
      this.precioBasePreview = null;
      return;
    }
    const idSuc = Number(raw.idSucursal) > 0 ? Number(raw.idSucursal) : null;
    this.cargandoPrecioBase = true;
    this.preciosClienteService.obtenerPrecioBaseReferencia(Number(raw.idProducto), idSuc).subscribe({
      next: (res: any) => {
        this.cargandoPrecioBase = false;
        this.precioBasePreview = (res && res.success && res.precio !== null && res.precio !== undefined)
          ? Number(res.precio)
          : null;
      },
      error: () => {
        this.cargandoPrecioBase = false;
        this.precioBasePreview = null;
      }
    });
  }

  onTipoAjusteChange(): void {
    this.actualizarValidadoresFormulario();
  }

  onSinVigenciaChange(): void {
    if (this.formPrecio.get('sin_vigencia')?.value) {
      this.formPrecio.get('fecha_inicio')?.setValue(null);
      this.formPrecio.get('fecha_fin')?.setValue(null);
    } else if (!this.formPrecio.get('fecha_inicio')?.value) {
      this.formPrecio.get('fecha_inicio')?.setValue(this.getHoyLocalISO());
    }
    this.actualizarValidadoresFormulario();
  }

  actualizarValidadoresFormulario(): void {
    const alcance = this.formPrecio.get('alcance')?.value || 'producto';
    const tipo = this.formPrecio.get('tipo_ajuste')?.value || 'fijo';
    const sinVig = !!this.formPrecio.get('sin_vigencia')?.value;

    const cProd = this.formPrecio.get('idProducto');
    const cCat = this.formPrecio.get('idCategoria');
    const cVal = this.formPrecio.get('valor_ajuste');
    const cCant = this.formPrecio.get('cantidad_minima');
    const cFIni = this.formPrecio.get('fecha_inicio');
    const cFFin = this.formPrecio.get('fecha_fin');

    cProd?.setValidators(alcance === 'producto' ? [Validators.required] : []);
    cCat?.setValidators(alcance === 'categoria' ? [Validators.required] : []);

    if (tipo === 'descuento_porcentaje') {
      cVal?.setValidators([Validators.required, Validators.min(0.01), Validators.max(100)]);
    } else if (tipo === 'fijo') {
      cVal?.setValidators([Validators.required, Validators.min(0)]);
    } else {
      cVal?.setValidators([Validators.required, Validators.min(0.01)]);
    }

    cCant?.setValidators([Validators.min(1)]);
    cFIni?.setValidators(sinVig ? [] : [Validators.required]);
    cFFin?.setValidators(sinVig ? [] : [Validators.required]);

    [cProd, cCat, cVal, cCant, cFIni, cFFin].forEach(c => c?.updateValueAndValidity({ emitEvent: false }));
  }

  get errorRegla(): string | null {
    const raw = this.formPrecio.getRawValue();
    if (!raw.sin_vigencia && raw.fecha_inicio && raw.fecha_fin && raw.fecha_fin < raw.fecha_inicio) {
      return 'La fecha de fin no puede ser anterior a la fecha de inicio.';
    }
    if (raw.alcance === 'todo' && raw.tipo_ajuste === 'fijo') {
      return 'Para "Todo el menú" elige descuento o aumento (% o $).';
    }
    return null;
  }

  get precioFinalPreview(): number | null {
    const raw = this.formPrecio.getRawValue();
    const val = Number(raw.valor_ajuste);
    if (raw.alcance !== 'producto' || isNaN(val)) return null;
    if (raw.tipo_ajuste === 'fijo') return Math.max(0, val);
    if (this.precioBasePreview === null) return null;
    const base = this.precioBasePreview;
    switch (raw.tipo_ajuste) {
      case 'descuento_porcentaje': return Math.max(0, Math.round((base - (base * (val / 100))) * 100) / 100);
      case 'aumento_porcentaje': return Math.round((base + (base * (val / 100))) * 100) / 100;
      case 'descuento_fijo': return Math.max(0, Math.round((base - val) * 100) / 100);
      case 'aumento_fijo': return Math.round((base + val) * 100) / 100;
      default: return base;
    }
  }

  get resumenTarifaPreview(): string {
    const v = this.formPrecio.getRawValue();
    const cli = this.clientes.find(c => Number(c.id) === Number(v.idCliente));
    const cliNom = cli ? cli.nombre : 'el cliente';

    let objetivo = 'todo el menú';
    if (v.alcance === 'producto') {
      const p = this.productos.find(x => Number(x.id) === Number(v.idProducto));
      objetivo = p ? `"${p.nombre}"` : 'el producto seleccionado';
    } else if (v.alcance === 'categoria') {
      const c = this.categorias.find(x => Number(x.id) === Number(v.idCategoria));
      objetivo = c ? `la categoría "${c.nombre}"` : 'la categoría seleccionada';
    }

    const val = Number(v.valor_ajuste || 0);
    let regla = '';
    if (v.tipo_ajuste === 'fijo') regla = `precio fijo de $${val.toFixed(2)} c/u`;
    else if (v.tipo_ajuste === 'descuento_porcentaje') regla = `${val}% de descuento`;
    else if (v.tipo_ajuste === 'aumento_porcentaje') regla = `+${val}% de recargo`;
    else if (v.tipo_ajuste === 'descuento_fijo') regla = `-$${val.toFixed(2)} por pieza`;
    else if (v.tipo_ajuste === 'aumento_fijo') regla = `+$${val.toFixed(2)} por pieza`;

    const minQty = Number(v.cantidad_minima) || 0;
    const prefQty = minQty > 1 ? ` (desde ${minQty} pzas)` : '';

    let detallePrecio = '';
    if (v.alcance === 'producto' && this.precioBasePreview !== null && this.precioFinalPreview !== null) {
      detallePrecio = ` · Base $${this.precioBasePreview.toFixed(2)} → Final $${this.precioFinalPreview.toFixed(2)}`;
    }

    const vig = v.sin_vigencia ? 'Permanente' : (v.fecha_inicio && v.fecha_fin ? `Del ${v.fecha_inicio} al ${v.fecha_fin}` : 'Con fechas');
    return `Para ${cliNom}: ${regla} en ${objetivo}${prefQty}${detallePrecio} · ${vig}`;
  }

  listarPreciosCliente() {
    const filterBranchId = (this.roleId === 2 || this.roleId === 6) ? this.idSucursal : undefined;
    this.preciosClienteService.listarPreciosCliente(filterBranchId).subscribe({
      next: (data: any) => {
        this.data = Array.isArray(data) ? data : [];
        this.aplicarFiltrosTabla();
      },
      error: (err: any) => {
        console.error(err);
        Swal.fire({ icon: 'error', title: 'Error', text: 'Error al cargar los precios especiales.' });
      }
    });
  }

  listarClientes() {
    this.clientesService.listarClientes().subscribe({
      next: (res: any) => {
        const lista = Array.isArray(res) ? res : (res && res.success && Array.isArray(res.data) ? res.data : []);
        // Excluir Cliente General (id = 1) porque las tarifas de cliente aplican solo a clientes registrados
        this.clientes = lista.filter((c: any) => Number(c.id) !== 1);
      },
      error: (err: any) => console.error(err)
    });
  }

  listarProductos() {
    this.productosService.listarProductos().subscribe({
      next: (res: any) => {
        if (res.success && Array.isArray(res.data)) {
          this.productos = res.data.filter((p: any) => p.se_vende === true || p.se_vende === 1);
        }
      },
      error: (err: any) => console.error(err)
    });
  }

  listarCategorias() {
    this.categoriasService.listarCategorias(true).subscribe({
      next: (res: any) => {
        if (res && res.success && Array.isArray(res.data)) {
          this.categorias = res.data;
        }
      },
      error: (err: any) => console.error(err)
    });
  }

  listarSucursales() {
    this.sucursalesService.getSucursalesByUsuario().subscribe({
      next: (res: any) => {
        if (res.success && Array.isArray(res.data)) {
          this.sucursales = res.data;
        }
      },
      error: (err: any) => console.error(err)
    });
  }

  nuevoPrecioCliente() {
    this.precioBasePreview = null;
    this.formPrecio.reset({
      id: null,
      idCliente: this.filtroClienteId || null,
      alcance: 'producto',
      idProducto: null,
      idCategoria: null,
      idSucursal: (this.roleId === 2 || this.roleId === 6) ? this.idSucursal : 0,
      tipo_ajuste: 'descuento_porcentaje',
      valor_ajuste: null,
      cantidad_minima: null,
      sin_vigencia: true,
      fecha_inicio: null,
      fecha_fin: null,
      notas: '',
      activo: true
    });

    if (this.roleId === 2 || this.roleId === 6) {
      this.formPrecio.get('idSucursal')?.setValue(this.idSucursal);
      this.formPrecio.get('idSucursal')?.disable();
    } else {
      this.formPrecio.get('idSucursal')?.enable();
    }

    this.actualizarValidadoresFormulario();
  }

  setEditar(precio: any) {
    this.precioBasePreview = precio.precio_base_actual !== null && precio.precio_base_actual !== undefined
      ? Number(precio.precio_base_actual)
      : null;

    this.formPrecio.reset({
      id: precio.id,
      idCliente: precio.idCliente,
      alcance: (precio.alcance === 'categoria' || precio.alcance === 'todo') ? precio.alcance : 'producto',
      idProducto: precio.idProducto || null,
      idCategoria: precio.idCategoria || null,
      idSucursal: precio.idSucursal === null || precio.idSucursal === undefined ? 0 : precio.idSucursal,
      tipo_ajuste: precio.tipo_ajuste || 'fijo',
      valor_ajuste: precio.valor_ajuste !== undefined ? precio.valor_ajuste : precio.precio_especial,
      cantidad_minima: precio.cantidad_minima || null,
      sin_vigencia: precio.sin_vigencia !== 0 && precio.sin_vigencia !== false,
      fecha_inicio: precio.fecha_inicio ? String(precio.fecha_inicio).slice(0, 10) : null,
      fecha_fin: precio.fecha_fin ? String(precio.fecha_fin).slice(0, 10) : null,
      notas: precio.notas || '',
      activo: precio.activo === 1 || precio.activo === true
    });

    if (this.roleId === 2 || this.roleId === 6) {
      this.formPrecio.get('idSucursal')?.setValue(this.idSucursal);
      this.formPrecio.get('idSucursal')?.disable();
    } else {
      this.formPrecio.get('idSucursal')?.enable();
    }

    this.actualizarValidadoresFormulario();
    if (this.formPrecio.get('alcance')?.value === 'producto' && this.formPrecio.get('idProducto')?.value) {
      this.onProductoOSucursalChange();
    }
  }

  guardar(): void {
    this.actualizarValidadoresFormulario();
    if (this.formPrecio.invalid || this.errorRegla) {
      this.formPrecio.markAllAsTouched();
      const faltantes: string[] = [];
      const raw = this.formPrecio.getRawValue();

      if (!raw.idCliente) faltantes.push('Selecciona un cliente');
      if (raw.alcance === 'producto' && !raw.idProducto) faltantes.push('Selecciona un producto');
      if (raw.alcance === 'categoria' && !raw.idCategoria) faltantes.push('Selecciona una categoría');

      const val = Number(raw.valor_ajuste);
      if (raw.valor_ajuste === null || raw.valor_ajuste === '' || isNaN(val)) {
        faltantes.push('Ingresa el valor del ajuste');
      } else if (raw.tipo_ajuste !== 'fijo' && val <= 0) {
        faltantes.push('El valor del ajuste debe ser mayor a 0');
      } else if (raw.tipo_ajuste === 'descuento_porcentaje' && val > 100) {
        faltantes.push('El porcentaje de descuento no puede superar 100%');
      }

      if (!raw.sin_vigencia) {
        if (!raw.fecha_inicio) faltantes.push('Ingresa la fecha de inicio (o activa "Siempre activo")');
        if (!raw.fecha_fin) faltantes.push('Ingresa la fecha de fin (o activa "Siempre activo")');
      }
      if (this.errorRegla) {
        faltantes.push(this.errorRegla);
      }

      Swal.fire({
        icon: 'warning',
        title: 'Faltan datos por llenar',
        html: `<ul class="text-start mb-0 ps-3">${faltantes.map(f => `<li>${f}</li>`).join('')}</ul>`,
        confirmButtonText: 'Entendido'
      });
      return;
    }

    const raw = this.formPrecio.getRawValue();
    const payload: any = {
      id: raw.id,
      idCliente: Number(raw.idCliente),
      alcance: raw.alcance || 'producto',
      idProducto: raw.alcance === 'producto' ? Number(raw.idProducto) : null,
      idCategoria: raw.alcance === 'categoria' ? Number(raw.idCategoria) : null,
      idSucursal: (raw.idSucursal === 0 || raw.idSucursal === '0' || !raw.idSucursal) ? null : Number(raw.idSucursal),
      tipo_ajuste: raw.tipo_ajuste,
      valor_ajuste: Number(raw.valor_ajuste),
      cantidad_minima: raw.cantidad_minima ? Number(raw.cantidad_minima) : null,
      sin_vigencia: !!raw.sin_vigencia,
      fecha_inicio: raw.sin_vigencia ? null : raw.fecha_inicio,
      fecha_fin: raw.sin_vigencia ? null : raw.fecha_fin,
      notas: (raw.notas || '').trim() || null,
      activo: raw.activo ? 1 : 0,
    };

    this.guardando = true;
    this.preciosClienteService.guardarPrecioCliente(payload).subscribe({
      next: (data: any) => {
        this.guardando = false;
        if (data.success) {
          this.listarPreciosCliente();
          Swal.fire({
            icon: 'success',
            title: 'Tarifa especial guardada',
            showConfirmButton: false,
            timer: 1400
          });
          document.getElementById('closeModalBtn')?.click();
        } else {
          Swal.fire({
            icon: 'error',
            title: 'Error al guardar',
            text: data.message || 'Verifique los datos.'
          });
        }
      },
      error: (err: any) => {
        this.guardando = false;
        console.error(err);
        Swal.fire({
          icon: 'error',
          title: 'Error al guardar',
          text: err?.error?.message || 'Hubo un error del servidor.'
        });
      }
    });
  }

  cambiarActivoRapido(item: any, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const prev = item.activo === 1 || item.activo === true;
    this.preciosClienteService.toggleActivo(item.id, checked).subscribe({
      next: (res: any) => {
        if (res && res.success) {
          item.activo = checked;
          this.aplicarFiltrosTabla();
        } else {
          (event.target as HTMLInputElement).checked = prev;
          Swal.fire('Atención', res?.message || 'No se pudo cambiar el estado de la tarifa.', 'warning');
        }
      },
      error: (err: any) => {
        (event.target as HTMLInputElement).checked = prev;
        console.error(err);
        Swal.fire('Error', 'No se pudo actualizar el estado de la tarifa.', 'error');
      }
    });
  }

  eliminar(id: number) {
    Swal.fire({
      title: '¿Está seguro?',
      text: '¿Desea eliminar este precio especial?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#d33',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        this.preciosClienteService.eliminarPrecioCliente(id).subscribe({
          next: (data: any) => {
            if (data.success) {
              this.listarPreciosCliente();
              Swal.fire({
                icon: 'success',
                title: 'Eliminado',
                text: 'El precio especial ha sido eliminado.',
                showConfirmButton: false,
                timer: 1500
              });
            } else {
              Swal.fire({
                icon: 'error',
                title: 'Error',
                text: data.message || 'No se pudo eliminar el precio especial.'
              });
            }
          },
          error: (err: any) => {
            console.error(err);
            Swal.fire({
              icon: 'error',
              title: 'Error',
              text: 'Hubo un error al eliminar el precio especial.'
            });
          }
        });
      }
    });
  }
}
