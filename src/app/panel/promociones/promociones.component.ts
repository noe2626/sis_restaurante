import { Component, OnInit, ViewChild, Inject, PLATFORM_ID } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatPaginator } from '@angular/material/paginator';
import { MatTableDataSource } from '@angular/material/table';
import { PromocionesService } from '../../services/promociones.service';
import { ProductosService } from '../../services/productos.service';
import { SucursalesService } from '../../services/sucursales.service';
import { CategoriasService, CategoriaProducto } from '../../services/categorias.service';
import { isPlatformBrowser } from '@angular/common';
import CryptoJS from 'crypto-js';
import { environment } from '../../../environments/environment';
import Swal from 'sweetalert2';

export type EstadoVigenciaPromo = 'vigente' | 'programada' | 'vencida' | 'pausada';

@Component({
  selector: 'app-promociones',
  templateUrl: './promociones.component.html',
  styleUrl: './promociones.component.css'
})
export class PromocionesComponent implements OnInit {
  data: Array<any> = [];
  displayedColumns: string[] = ['aplica', 'sucursal', 'descripcion', 'regla', 'vigencia', 'estado', 'modificar', 'eliminar'];
  dataSource = new MatTableDataSource<any>([]);
  totalItems = 0;
  @ViewChild(MatPaginator) paginator: MatPaginator | null = null;
  formPromo: FormGroup;

  productos: Array<any> = [];
  categorias: CategoriaProducto[] = [];
  sucursales: Array<any> = [];
  filteredData: Array<any> = [];

  terminoBusqueda: string = '';
  filtroEstado: 'todas' | EstadoVigenciaPromo = 'todas';

  diasCatalogo = [
    { id: 1, corto: 'L', nombre: 'Lun' },
    { id: 2, corto: 'M', nombre: 'Mar' },
    { id: 3, corto: 'X', nombre: 'Mié' },
    { id: 4, corto: 'J', nombre: 'Jue' },
    { id: 5, corto: 'V', nombre: 'Vie' },
    { id: 6, corto: 'S', nombre: 'Sáb' },
    { id: 0, corto: 'D', nombre: 'Dom' },
  ];
  diasSeleccionados = new Set<number>();
  restringirHorarioDias: boolean = false;

  roleId: number = 0;
  idSucursal: number = 0;
  guardando: boolean = false;

  constructor(
    private promocionesService: PromocionesService,
    private productosService: ProductosService,
    private categoriasService: CategoriasService,
    private sucursalesService: SucursalesService,
    private fb: FormBuilder,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    this.formPromo = this.fb.group({
      id: [null],
      alcance: ['producto', Validators.required],
      idProducto: [null],
      idCategoria: [null],
      idSucursal: [0],
      descripcion: [null, Validators.required],
      tipo: ['porcentaje', Validators.required],
      valor: [0],
      cantidad_compra: [null],
      cantidad_paga: [null], // Auxiliar UI para oferta_dinamica (Lleva X, Paga Y)
      cantidad_gratis: [null],
      idProductoRegalo: [null],
      sin_vigencia: [false],
      fecha_inicio: [null],
      fecha_fin: [null],
      hora_inicio: [null],
      hora_fin: [null],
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
          console.error('Error decrypting role in promotions:', e);
        }
      }
    }

    this.listarPromociones();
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

  getEstadoPromo(promo: any): EstadoVigenciaPromo {
    const activa = promo.activo === 1 || promo.activo === true;
    if (!activa) return 'pausada';
    if (promo.sin_vigencia === 1 || promo.sin_vigencia === true) return 'vigente';
    const hoy = this.getHoyLocalISO();
    const ini = promo.fecha_inicio ? String(promo.fecha_inicio).slice(0, 10) : '';
    const fin = promo.fecha_fin ? String(promo.fecha_fin).slice(0, 10) : '';
    if (ini && ini > hoy) return 'programada';
    if (fin && fin < hoy) return 'vencida';
    return 'vigente';
  }

  getConteoEstado(estado: 'todas' | EstadoVigenciaPromo): number {
    if (estado === 'todas') return this.data.length;
    return this.data.filter(p => this.getEstadoPromo(p) === estado).length;
  }

  setFiltroEstado(estado: 'todas' | EstadoVigenciaPromo): void {
    this.filtroEstado = estado;
    this.aplicarFiltrosTabla();
  }

  onSearch(event: Event): void {
    this.terminoBusqueda = (event.target as HTMLInputElement).value.trim().toLowerCase();
    this.aplicarFiltrosTabla();
  }

  private aplicarFiltrosTabla(): void {
    const term = this.terminoBusqueda;
    this.filteredData = this.data.filter(item => {
      if (this.filtroEstado !== 'todas' && this.getEstadoPromo(item) !== this.filtroEstado) {
        return false;
      }
      if (!term) return true;
      const desc = (item.descripcion || '').toLowerCase();
      const prod = (item.producto?.nombre || '').toLowerCase();
      const cat = (item.categoria?.nombre || '').toLowerCase();
      const regalo = (item.producto_regalo?.nombre || item.productoRegalo?.nombre || '').toLowerCase();
      return desc.includes(term) || prod.includes(term) || cat.includes(term) || regalo.includes(term);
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

  setAlcance(alcance: 'producto' | 'categoria'): void {
    this.formPromo.get('alcance')?.setValue(alcance);
    if (alcance === 'producto') {
      this.formPromo.get('idCategoria')?.setValue(null);
    } else {
      this.formPromo.get('idProducto')?.setValue(null);
    }
    this.actualizarValidadoresFormulario();
  }

  onTipoChange(): void {
    const tipo = this.formPromo.get('tipo')?.value;
    if (tipo === 'oferta_dinamica') {
      if (!this.formPromo.get('cantidad_compra')?.value || Number(this.formPromo.get('cantidad_compra')?.value) < 2) {
        this.formPromo.get('cantidad_compra')?.setValue(2);
      }
      const lleva = Number(this.formPromo.get('cantidad_compra')?.value) || 2;
      const pagaActual = Number(this.formPromo.get('cantidad_paga')?.value);
      if (!pagaActual || pagaActual >= lleva || pagaActual < 1) {
        this.formPromo.get('cantidad_paga')?.setValue(Math.max(1, lleva - 1));
      }
    } else if (tipo === 'regalo') {
      if (!this.formPromo.get('cantidad_compra')?.value) {
        this.formPromo.get('cantidad_compra')?.setValue(2);
      }
      if (!this.formPromo.get('cantidad_gratis')?.value) {
        this.formPromo.get('cantidad_gratis')?.setValue(1);
      }
    } else if (tipo === 'mayoreo') {
      if (!this.formPromo.get('cantidad_compra')?.value) {
        this.formPromo.get('cantidad_compra')?.setValue(10);
      }
    }
    this.actualizarValidadoresFormulario();
  }

  onSinVigenciaChange(): void {
    const sinVig = !!this.formPromo.get('sin_vigencia')?.value;
    if (sinVig) {
      this.formPromo.get('fecha_inicio')?.setValue(null);
      this.formPromo.get('fecha_fin')?.setValue(null);
    }
    this.actualizarValidadoresFormulario();
  }

  toggleDia(diaId: number): void {
    if (this.diasSeleccionados.has(diaId)) {
      this.diasSeleccionados.delete(diaId);
    } else {
      this.diasSeleccionados.add(diaId);
    }
  }

  seleccionarPresetDias(preset: 'todos' | 'entre_semana' | 'fin_semana'): void {
    this.diasSeleccionados.clear();
    if (preset === 'entre_semana') {
      [1, 2, 3, 4, 5].forEach(d => this.diasSeleccionados.add(d));
    } else if (preset === 'fin_semana') {
      [5, 6, 0].forEach(d => this.diasSeleccionados.add(d));
    }
  }

  limpiarHorario(): void {
    this.formPromo.get('hora_inicio')?.setValue(null);
    this.formPromo.get('hora_fin')?.setValue(null);
  }

  onRestringirHorarioDiasChange(): void {
    if (!this.restringirHorarioDias) {
      this.diasSeleccionados.clear();
      this.limpiarHorario();
    }
  }

  actualizarValidadoresFormulario(): void {
    const alcance = this.formPromo.get('alcance')?.value || 'producto';
    const tipo = this.formPromo.get('tipo')?.value || 'fijo';
    const sinVigencia = !!this.formPromo.get('sin_vigencia')?.value;

    const cProd = this.formPromo.get('idProducto');
    const cCat = this.formPromo.get('idCategoria');
    const cVal = this.formPromo.get('valor');
    const cCompra = this.formPromo.get('cantidad_compra');
    const cPaga = this.formPromo.get('cantidad_paga');
    const cGratis = this.formPromo.get('cantidad_gratis');
    const cRegalo = this.formPromo.get('idProductoRegalo');
    const cFIni = this.formPromo.get('fecha_inicio');
    const cFFin = this.formPromo.get('fecha_fin');

    cProd?.setValidators(alcance === 'producto' ? [Validators.required] : []);
    cCat?.setValidators(alcance === 'categoria' ? [Validators.required] : []);

    if (tipo === 'porcentaje') {
      cVal?.setValidators([Validators.required, Validators.min(0.01), Validators.max(100)]);
      cCompra?.setValidators([Validators.min(1)]);
      cPaga?.setValidators([]);
      cGratis?.setValidators([]);
      cRegalo?.setValidators([]);
    } else if (tipo === 'fijo' || tipo === 'descuento_fijo') {
      cVal?.setValidators([Validators.required, Validators.min(0.01)]);
      cCompra?.setValidators([Validators.min(1)]);
      cPaga?.setValidators([]);
      cGratis?.setValidators([]);
      cRegalo?.setValidators([]);
    } else if (tipo === 'mayoreo') {
      cVal?.setValidators([Validators.required, Validators.min(0.01)]);
      cCompra?.setValidators([Validators.required, Validators.min(1)]);
      cPaga?.setValidators([]);
      cGratis?.setValidators([]);
      cRegalo?.setValidators([]);
    } else if (tipo === 'oferta_dinamica') {
      cVal?.setValidators([]);
      cCompra?.setValidators([Validators.required, Validators.min(2)]);
      cPaga?.setValidators([Validators.required, Validators.min(1)]);
      cGratis?.setValidators([]);
      cRegalo?.setValidators([]);
    } else if (tipo === 'regalo') {
      cVal?.setValidators([]);
      cCompra?.setValidators([Validators.required, Validators.min(1)]);
      cPaga?.setValidators([]);
      cGratis?.setValidators([Validators.required, Validators.min(1)]);
      cRegalo?.setValidators([Validators.required]);
    }

    cFIni?.setValidators(sinVigencia ? [] : [Validators.required]);
    cFFin?.setValidators(sinVigencia ? [] : [Validators.required]);

    [cProd, cCat, cVal, cCompra, cPaga, cGratis, cRegalo, cFIni, cFFin].forEach(c => c?.updateValueAndValidity({ emitEvent: false }));
  }

  get errorReglaDinamica(): string | null {
    const raw = this.formPromo.getRawValue();
    if (raw.tipo === 'oferta_dinamica') {
      const lleva = Number(raw.cantidad_compra) || 0;
      const paga = Number(raw.cantidad_paga) || 0;
      if (lleva >= 2 && paga >= lleva) {
        return 'La cantidad que paga debe ser menor a la cantidad que lleva.';
      }
    }
    if (!raw.sin_vigencia && raw.fecha_inicio && raw.fecha_fin && raw.fecha_fin < raw.fecha_inicio) {
      return 'La fecha de fin no puede ser anterior a la fecha de inicio.';
    }
    if ((raw.hora_inicio && !raw.hora_fin) || (!raw.hora_inicio && raw.hora_fin)) {
      return 'Si defines horario, ingresa tanto hora de inicio como hora de fin.';
    }
    return null;
  }

  get resumenReglaPreview(): string {
    const v = this.formPromo.getRawValue();
    let objetivo = 'el producto';
    if (v.alcance === 'categoria') {
      const cat = this.categorias.find(c => Number(c.id) === Number(v.idCategoria));
      objetivo = cat ? `la categoría "${cat.nombre}"` : 'la categoría seleccionada';
    } else {
      const prod = this.productos.find(p => Number(p.id) === Number(v.idProducto));
      objetivo = prod ? `"${prod.nombre}"` : 'el producto seleccionado';
    }

    const minQty = Number(v.cantidad_compra) || 0;
    let accion = '';
    if (v.tipo === 'fijo') {
      accion = minQty > 1
        ? `A partir de ${minQty} pzas de ${objetivo}, precio fijo de $${Number(v.valor || 0).toFixed(2)} c/u`
        : `Precio fijo de $${Number(v.valor || 0).toFixed(2)} c/u en ${objetivo}`;
    } else if (v.tipo === 'descuento_fijo') {
      accion = minQty > 1
        ? `A partir de ${minQty} pzas de ${objetivo}, descuento de $${Number(v.valor || 0).toFixed(2)} por pieza`
        : `Descuento de $${Number(v.valor || 0).toFixed(2)} por pieza en ${objetivo}`;
    } else if (v.tipo === 'porcentaje') {
      accion = minQty > 1
        ? `A partir de ${minQty} pzas de ${objetivo}, ${Number(v.valor || 0)}% de descuento`
        : `${Number(v.valor || 0)}% de descuento en ${objetivo}`;
    } else if (v.tipo === 'mayoreo') {
      accion = `Llevando ${minQty || 1}+ pzas de ${objetivo}, precio de mayoreo $${Number(v.valor || 0).toFixed(2)} c/u`;
    } else if (v.tipo === 'oferta_dinamica') {
      const lleva = Number(v.cantidad_compra) || 2;
      const paga = Number(v.cantidad_paga) || 1;
      const gratis = Math.max(0, lleva - paga);
      accion = `Llevando ${lleva} en ${objetivo}, el cliente paga ${paga} (${gratis} gratis)`;
    } else if (v.tipo === 'regalo') {
      const pReg = this.productos.find(p => Number(p.id) === Number(v.idProductoRegalo));
      const nomReg = pReg ? pReg.nombre : 'producto de regalo';
      accion = `En la compra de ${minQty || 1} de ${objetivo}, se regala ${v.cantidad_gratis || 1} × ${nomReg} ($0.00)`;
    }

    const partesTiempo: string[] = [];
    if (v.sin_vigencia) {
      partesTiempo.push('Permanente');
    } else if (v.fecha_inicio && v.fecha_fin) {
      partesTiempo.push(`Del ${v.fecha_inicio} al ${v.fecha_fin}`);
    }
    if (this.diasSeleccionados.size > 0 && this.diasSeleccionados.size < 7) {
      const nombres = this.diasCatalogo.filter(d => this.diasSeleccionados.has(d.id)).map(d => d.nombre);
      partesTiempo.push(nombres.join(', '));
    } else {
      partesTiempo.push('Todos los días');
    }
    if (v.hora_inicio && v.hora_fin) {
      partesTiempo.push(`${String(v.hora_inicio).slice(0, 5)} a ${String(v.hora_fin).slice(0, 5)}`);
    }

    return `${accion} · ${partesTiempo.join(' · ')}`;
  }

  formatearDias(diasCsv: string | null): string {
    if (!diasCsv) return '';
    const set = new Set(diasCsv.split(',').map(x => Number(x.trim())));
    return this.diasCatalogo.filter(d => set.has(d.id)).map(d => d.nombre).join(', ');
  }

  formatearHorario(ini: string | null, fin: string | null): string {
    if (!ini || !fin) return '';
    return `${String(ini).slice(0, 5)}–${String(fin).slice(0, 5)}`;
  }

  getNombreProductoRegalo(promo: any): string {
    return promo.producto_regalo?.nombre || promo.productoRegalo?.nombre || `Producto #${promo.idProductoRegalo}`;
  }

  listarPromociones() {
    const filterBranchId = (this.roleId === 2 || this.roleId === 6) ? this.idSucursal : undefined;
    this.promocionesService.listarPromociones(filterBranchId).subscribe({
      next: (data: any) => {
        if (Array.isArray(data)) {
          this.data = data;
        } else if (data && data.success && Array.isArray(data.data)) {
          this.data = data.data;
        } else {
          this.data = [];
        }
        this.aplicarFiltrosTabla();
      },
      error: (err: any) => {
        console.error(err);
        Swal.fire({ icon: 'error', title: 'Error', text: 'Error al cargar promociones.' });
      }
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

  nuevaPromocion() {
    this.diasSeleccionados.clear();
    this.restringirHorarioDias = false;
    this.formPromo.reset({
      id: null,
      alcance: 'producto',
      idProducto: null,
      idCategoria: null,
      idSucursal: (this.roleId === 2 || this.roleId === 6) ? this.idSucursal : 0,
      descripcion: null,
      tipo: 'porcentaje',
      valor: null,
      cantidad_compra: null,
      cantidad_paga: null,
      cantidad_gratis: null,
      idProductoRegalo: null,
      sin_vigencia: false,
      fecha_inicio: this.getHoyLocalISO(),
      fecha_fin: null,
      hora_inicio: null,
      hora_fin: null,
      activo: true
    });

    if (this.roleId === 2 || this.roleId === 6) {
      this.formPromo.get('idSucursal')?.setValue(this.idSucursal);
      this.formPromo.get('idSucursal')?.disable();
    } else {
      this.formPromo.get('idSucursal')?.enable();
    }

    this.actualizarValidadoresFormulario();
  }

  setEditar(promo: any) {
    this.diasSeleccionados.clear();
    if (promo.dias_semana) {
      String(promo.dias_semana).split(',').forEach(d => {
        const n = parseInt(d.trim(), 10);
        if (!isNaN(n) && n >= 0 && n <= 6) {
          this.diasSeleccionados.add(n);
        }
      });
    }
    this.restringirHorarioDias = this.diasSeleccionados.size > 0 || !!(promo.hora_inicio && promo.hora_fin);

    const lleva = promo.cantidad_compra ? Number(promo.cantidad_compra) : null;
    const gratis = promo.cantidad_gratis ? Number(promo.cantidad_gratis) : null;
    const paga = promo.tipo === 'oferta_dinamica' && lleva && gratis ? Math.max(1, lleva - gratis) : null;

    this.formPromo.reset({
      id: promo.id,
      alcance: promo.alcance === 'categoria' ? 'categoria' : 'producto',
      idProducto: promo.idProducto || null,
      idCategoria: promo.idCategoria || null,
      idSucursal: promo.idSucursal === null || promo.idSucursal === undefined ? 0 : promo.idSucursal,
      descripcion: promo.descripcion,
      tipo: promo.tipo,
      valor: promo.valor,
      cantidad_compra: lleva,
      cantidad_paga: paga,
      cantidad_gratis: gratis,
      idProductoRegalo: promo.idProductoRegalo || null,
      sin_vigencia: promo.sin_vigencia === 1 || promo.sin_vigencia === true,
      fecha_inicio: promo.fecha_inicio ? String(promo.fecha_inicio).slice(0, 10) : null,
      fecha_fin: promo.fecha_fin ? String(promo.fecha_fin).slice(0, 10) : null,
      hora_inicio: promo.hora_inicio ? String(promo.hora_inicio).slice(0, 5) : null,
      hora_fin: promo.hora_fin ? String(promo.hora_fin).slice(0, 5) : null,
      activo: promo.activo === 1 || promo.activo === true
    });

    if (this.roleId === 2 || this.roleId === 6) {
      this.formPromo.get('idSucursal')?.setValue(this.idSucursal);
      this.formPromo.get('idSucursal')?.disable();
    } else {
      this.formPromo.get('idSucursal')?.enable();
    }

    this.actualizarValidadoresFormulario();
  }

  guardar(): void {
    this.actualizarValidadoresFormulario();
    if (this.formPromo.invalid || this.errorReglaDinamica) {
      this.formPromo.markAllAsTouched();
      const faltantes: string[] = [];
      const raw = this.formPromo.getRawValue();

      if (raw.alcance === 'producto' && !raw.idProducto) faltantes.push('Selecciona un producto');
      if (raw.alcance === 'categoria' && !raw.idCategoria) faltantes.push('Selecciona una categoría');
      if (!(raw.descripcion || '').trim()) faltantes.push('Ingresa el nombre / descripción de la promoción');

      if (['fijo', 'descuento_fijo', 'porcentaje', 'mayoreo'].includes(raw.tipo)) {
        const val = Number(raw.valor);
        if (!val || val <= 0) {
          faltantes.push('Ingresa un valor mayor a 0');
        } else if (raw.tipo === 'porcentaje' && val > 100) {
          faltantes.push('El porcentaje no puede superar 100%');
        }
        if (raw.tipo === 'mayoreo' && (!raw.cantidad_compra || Number(raw.cantidad_compra) < 1)) {
          faltantes.push('Ingresa la cantidad mínima de piezas para mayoreo');
        }
      } else if (raw.tipo === 'oferta_dinamica') {
        if (!raw.cantidad_compra || Number(raw.cantidad_compra) < 2) faltantes.push('Cantidad que lleva debe ser al menos 2');
        if (!raw.cantidad_paga || Number(raw.cantidad_paga) < 1) faltantes.push('Cantidad que paga debe ser al menos 1');
      } else if (raw.tipo === 'regalo') {
        if (!raw.cantidad_compra || Number(raw.cantidad_compra) < 1) faltantes.push('Ingresa cuántas piezas debe comprar');
        if (!raw.cantidad_gratis || Number(raw.cantidad_gratis) < 1) faltantes.push('Ingresa cuántas piezas se regalan');
        if (!raw.idProductoRegalo) faltantes.push('Selecciona el producto de regalo');
      }

      if (!raw.sin_vigencia) {
        if (!raw.fecha_inicio) faltantes.push('Ingresa la fecha de inicio (o activa "Siempre activa")');
        if (!raw.fecha_fin) faltantes.push('Ingresa la fecha de fin (o activa "Siempre activa")');
      }

      if (this.errorReglaDinamica) {
        faltantes.push(this.errorReglaDinamica);
      }

      const listaHtml = faltantes.length > 0
        ? `<ul class="text-start mb-0 ps-3">${faltantes.map(f => `<li>${f}</li>`).join('')}</ul>`
        : 'Revisa los campos obligatorios marcados en rojo.';

      Swal.fire({
        icon: 'warning',
        title: 'Faltan datos por llenar',
        html: listaHtml,
        confirmButtonText: 'Entendido'
      });
      return;
    }

    const raw = this.formPromo.getRawValue();
    const payload: any = {
      id: raw.id,
      alcance: raw.alcance || 'producto',
      idProducto: raw.alcance === 'producto' ? raw.idProducto : null,
      idCategoria: raw.alcance === 'categoria' ? raw.idCategoria : null,
      idSucursal: (raw.idSucursal === 0 || raw.idSucursal === '0' || !raw.idSucursal) ? null : Number(raw.idSucursal),
      descripcion: (raw.descripcion || '').trim(),
      tipo: raw.tipo,
      valor: ['oferta_dinamica', 'regalo'].includes(raw.tipo) ? 0 : Number(raw.valor || 0),
      cantidad_compra: raw.cantidad_compra ? Number(raw.cantidad_compra) : null,
      cantidad_gratis: null,
      idProductoRegalo: raw.tipo === 'regalo' ? Number(raw.idProductoRegalo) : null,
      sin_vigencia: !!raw.sin_vigencia,
      fecha_inicio: raw.sin_vigencia ? null : raw.fecha_inicio,
      fecha_fin: raw.sin_vigencia ? null : raw.fecha_fin,
      dias_semana: (this.diasSeleccionados.size > 0 && this.diasSeleccionados.size < 7)
        ? Array.from(this.diasSeleccionados).sort((a, b) => a - b).join(',')
        : null,
      hora_inicio: raw.hora_inicio || null,
      hora_fin: raw.hora_fin || null,
      activo: raw.activo ? 1 : 0,
    };

    if (raw.tipo === 'oferta_dinamica') {
      const lleva = Number(raw.cantidad_compra) || 2;
      const paga = Number(raw.cantidad_paga) || 1;
      payload.cantidad_compra = lleva;
      payload.cantidad_gratis = Math.max(1, lleva - paga);
    } else if (raw.tipo === 'regalo') {
      payload.cantidad_gratis = Number(raw.cantidad_gratis) || 1;
    }

    this.guardando = true;
    this.promocionesService.guardarPromocion(payload).subscribe({
      next: (data: any) => {
        this.guardando = false;
        if (data.success) {
          this.listarPromociones();
          Swal.fire({
            icon: 'success',
            title: 'Promoción guardada',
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

  cambiarActivoRapido(promo: any, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const prev = promo.activo === 1 || promo.activo === true;
    this.promocionesService.toggleActivo(promo.id, checked).subscribe({
      next: (res: any) => {
        if (res && res.success) {
          promo.activo = checked;
          this.aplicarFiltrosTabla();
        } else {
          (event.target as HTMLInputElement).checked = prev;
          Swal.fire('Atención', res?.message || 'No se pudo cambiar el estado de la promoción.', 'warning');
        }
      },
      error: (err: any) => {
        (event.target as HTMLInputElement).checked = prev;
        console.error(err);
        Swal.fire('Error', 'No se pudo actualizar el estado de la promoción.', 'error');
      }
    });
  }

  eliminar(id: number) {
    Swal.fire({
      title: '¿Está seguro?',
      text: '¿Desea eliminar esta promoción?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#d33',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        this.promocionesService.eliminarPromocion(id).subscribe({
          next: (data: any) => {
            if (data.success) {
              this.listarPromociones();
              Swal.fire({
                icon: 'success',
                title: 'Eliminado',
                text: 'La promoción ha sido eliminada.',
                showConfirmButton: false,
                timer: 1500
              });
            } else {
              Swal.fire({
                icon: 'error',
                title: 'Error',
                text: data.message || 'No se pudo eliminar la promoción.'
              });
            }
          },
          error: (err: any) => {
            console.error(err);
            Swal.fire({
              icon: 'error',
              title: 'Error',
              text: 'Hubo un error al eliminar la promoción.'
            });
          }
        });
      }
    });
  }
}
