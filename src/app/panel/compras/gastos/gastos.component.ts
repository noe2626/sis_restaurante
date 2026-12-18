import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import Swal from 'sweetalert2';
import CryptoJS from 'crypto-js';
import { environment } from '../../../../environments/environment';
import { CategoriaGastoItem, GastosService } from '../../../services/gastos.service';
import { SucursalesService } from '../../../services/sucursales.service';

declare var bootstrap: any;

@Component({
  selector: 'app-gastos',
  templateUrl: './gastos.component.html',
  styleUrl: './gastos.component.css'
})
export class GastosComponent implements OnInit {
  gastos: any[] = [];
  categorias: CategoriaGastoItem[] = [];
  sucursales: Array<{ id: number; nombre: string }> = [];
  roleId: number = 0;

  cargando: boolean = false;
  guardando: boolean = false;
  editandoId: number | null = null;

  resumen = {
    total_activos: 0,
    cantidad_activos: 0,
    total_fijos: 0,
    total_cancelados: 0,
    por_categoria: [] as Array<{
      idCategoriaGasto: number | null;
      nombre: string;
      color: string;
      icono: string;
      cantidad: number;
      total: number;
      porcentaje: number;
    }>
  };

  filtros = {
    idSucursal: 'todas' as string,
    fecha_inicio: '',
    fecha_fin: '',
    idCategoriaGasto: 0,
    metodo_pago: 'todos',
    estatus: 'activo',
    solo_recurrentes: false,
    busqueda: ''
  };

  formGasto: FormGroup;

  // Modal gestión rápida de categorías de gasto
  nuevaCatNombre: string = '';
  nuevaCatColor: string = '#0b1e3d';
  guardandoCat: boolean = false;
  readonly coloresCat = ['#0b1e3d', '#7c3aed', '#2563eb', '#d97706', '#ea580c', '#0891b2', '#16a34a', '#db2777', '#dc2626', '#475569'];

  constructor(
    private fb: FormBuilder,
    private gastosService: GastosService,
    private sucursalesService: SucursalesService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    this.formGasto = this.fb.group({
      fecha: [this.formatDate(new Date()), Validators.required],
      idSucursal: [null],
      idCategoriaGasto: [null, Validators.required],
      concepto: ['', [Validators.required, Validators.maxLength(200)]],
      monto: [null, [Validators.required, Validators.min(0.01)]],
      metodo_pago: ['efectivo', Validators.required],
      proveedor: ['', Validators.maxLength(150)],
      referencia: ['', Validators.maxLength(100)],
      es_recurrente: [false],
      notas: ['', Validators.maxLength(1000)]
    });
  }

  ngOnInit(): void {
    this.roleId = this.obtenerRoleId();
    const hoy = new Date();
    const primerDia = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    this.filtros.fecha_inicio = this.formatDate(primerDia);
    this.filtros.fecha_fin = this.formatDate(hoy);

    this.cargarSucursales();
    this.cargarCategorias();
    this.listarGastos();
  }

  get esAdmin(): boolean {
    return this.roleId === 1;
  }

  get categoriaPrincipal(): { nombre: string; total: number; porcentaje: number } | null {
    return this.resumen.por_categoria.length > 0 ? this.resumen.por_categoria[0] : null;
  }

  private obtenerRoleId(): number {
    if (!isPlatformBrowser(this.platformId)) return 0;
    try {
      const enc = localStorage.getItem('idTipo') || '';
      if (!enc) return 0;
      return parseInt(CryptoJS.AES.decrypt(enc, environment.secretKey).toString(CryptoJS.enc.Utf8), 10) || 0;
    } catch {
      return 0;
    }
  }

  private formatDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private getSucursalActualId(): number | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    const val = parseInt(localStorage.getItem('idSucursal') || '0', 10);
    return val > 0 ? val : null;
  }

  cargarSucursales(): void {
    const obs = this.esAdmin
      ? this.sucursalesService.getAllSucursales()
      : this.sucursalesService.getSucursalesByUsuario();

    obs.subscribe({
      next: (res: any) => {
        const raw = Array.isArray(res) ? res : (res?.data || res?.sucursales || []);
        this.sucursales = raw
          .map((s: any) => ({
            id: Number(s.idSucursal ?? s.id ?? 0),
            nombre: s.sucursal || s.nombre || 'Sucursal'
          }))
          .filter((s: any) => s.id > 0);
      },
      error: () => {
        this.sucursales = [];
      }
    });
  }

  cargarCategorias(): void {
    this.gastosService.listarCategorias().subscribe({
      next: (res: any) => {
        this.categorias = res?.success ? (res.data || []) : [];
      },
      error: () => {
        this.categorias = [];
      }
    });
  }

  listarGastos(): void {
    this.cargando = true;
    this.gastosService.listarGastos(this.filtros).subscribe({
      next: (res: any) => {
        this.cargando = false;
        if (res && res.success) {
          this.gastos = res.data || [];
          if (res.resumen) {
            this.resumen = res.resumen;
          }
        }
      },
      error: (err) => {
        this.cargando = false;
        Swal.fire('Error', err?.error?.message || 'No se pudieron cargar los gastos.', 'error');
      }
    });
  }

  filtrarPorCategoriaPill(idCat: number | null): void {
    if (!idCat) return;
    this.filtros.idCategoriaGasto = this.filtros.idCategoriaGasto === idCat ? 0 : idCat;
    this.listarGastos();
  }

  limpiarFiltros(): void {
    const hoy = new Date();
    const primerDia = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    this.filtros = {
      idSucursal: 'todas',
      fecha_inicio: this.formatDate(primerDia),
      fecha_fin: this.formatDate(hoy),
      idCategoriaGasto: 0,
      metodo_pago: 'todos',
      estatus: 'activo',
      solo_recurrentes: false,
      busqueda: ''
    };
    this.listarGastos();
  }

  nuevoGasto(): void {
    this.editandoId = null;
    const sucDefault = this.getSucursalActualId() || (this.sucursales[0]?.id ?? null);
    this.formGasto.reset({
      fecha: this.formatDate(new Date()),
      idSucursal: sucDefault,
      idCategoriaGasto: this.categorias[0]?.id ?? null,
      concepto: '',
      monto: null,
      metodo_pago: 'efectivo',
      proveedor: '',
      referencia: '',
      es_recurrente: false,
      notas: ''
    });
  }

  editarGasto(g: any): void {
    this.editandoId = g.id;
    this.formGasto.reset({
      fecha: g.fecha ? String(g.fecha).slice(0, 10) : this.formatDate(new Date()),
      idSucursal: g.idSucursal ? Number(g.idSucursal) : null,
      idCategoriaGasto: Number(g.idCategoriaGasto),
      concepto: g.concepto || '',
      monto: Number(g.monto) || 0,
      metodo_pago: g.metodo_pago || 'efectivo',
      proveedor: g.proveedor || '',
      referencia: g.referencia || '',
      es_recurrente: !!g.es_recurrente,
      notas: g.notas || ''
    });
  }

  guardarGasto(): void {
    if (this.formGasto.invalid) {
      this.formGasto.markAllAsTouched();
      return;
    }

    const val = this.formGasto.value;
    if (!this.esAdmin && !val.idSucursal) {
      Swal.fire('Sucursal requerida', 'Selecciona la sucursal a la que corresponde el gasto.', 'warning');
      return;
    }

    this.guardando = true;
    const req$ = this.editandoId
      ? this.gastosService.actualizarGasto(this.editandoId, val)
      : this.gastosService.crearGasto(val);

    req$.subscribe({
      next: (res: any) => {
        this.guardando = false;
        if (res && res.success) {
          const el = document.getElementById('gastoModal');
          if (el) bootstrap.Modal.getInstance(el)?.hide();
          Swal.fire({
            icon: 'success',
            title: this.editandoId ? 'Gasto actualizado' : 'Gasto registrado',
            showConfirmButton: false,
            timer: 1300
          });
          this.listarGastos();
          this.cargarCategorias();
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo guardar el gasto.', 'warning');
        }
      },
      error: (err) => {
        this.guardando = false;
        Swal.fire('Error', err?.error?.message || 'Error al guardar el gasto.', 'error');
      }
    });
  }

  cancelarGasto(g: any): void {
    Swal.fire({
      title: '¿Cancelar este gasto?',
      html: `<div class="small text-muted mb-2"><strong>${g.concepto}</strong> (${new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(g.monto))}) dejará de descontarse en los reportes financieros.</div>`,
      input: 'text',
      inputLabel: 'Motivo de cancelación *',
      inputPlaceholder: 'Ej. Captura duplicada, monto incorrecto...',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Sí, cancelar gasto',
      cancelButtonText: 'Volver',
      inputValidator: (v) => (!v || !v.trim() ? 'Escribe un motivo de cancelación.' : null)
    }).then((result) => {
      if (!result.isConfirmed || !result.value) return;
      this.gastosService.cancelarGasto(g.id, result.value).subscribe({
        next: (res: any) => {
          if (res && res.success) {
            Swal.fire({
              icon: 'success',
              title: 'Gasto cancelado',
              showConfirmButton: false,
              timer: 1300
            });
            this.listarGastos();
          } else {
            Swal.fire('Atención', res?.message || 'No se pudo cancelar.', 'warning');
          }
        },
        error: (err) => {
          Swal.fire('Error', err?.error?.message || 'Error al cancelar el gasto.', 'error');
        }
      });
    });
  }

  // =========================================================
  // CATEGORÍAS DE GASTO
  // =========================================================

  agregarCategoriaGasto(): void {
    const nombre = this.nuevaCatNombre.trim();
    if (!nombre) return;
    this.guardandoCat = true;
    this.gastosService.crearCategoria({ nombre, color: this.nuevaCatColor, icono: 'bi-receipt-cutoff' }).subscribe({
      next: (res: any) => {
        this.guardandoCat = false;
        if (res && res.success) {
          this.nuevaCatNombre = '';
          this.cargarCategorias();
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo crear la categoría.', 'warning');
        }
      },
      error: (err) => {
        this.guardandoCat = false;
        Swal.fire('Error', err?.error?.message || 'Error al crear la categoría.', 'error');
      }
    });
  }

  eliminarCategoriaGasto(cat: CategoriaGastoItem): void {
    this.gastosService.eliminarCategoria(cat.id).subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.cargarCategorias();
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo eliminar.', 'warning');
        }
      },
      error: (err) => {
        Swal.fire('Atención', err?.error?.message || 'No se pudo eliminar esta categoría.', 'warning');
      }
    });
  }
}
