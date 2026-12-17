import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import Swal from 'sweetalert2';
import {
  CATEGORIA_COLORES_PRESET,
  CATEGORIA_ICONOS_PRESET,
  CategoriaProducto,
  CategoriasService
} from '../../../services/categorias.service';

declare var bootstrap: any;

@Component({
  selector: 'app-categorias',
  templateUrl: './categorias.component.html',
  styleUrl: './categorias.component.css'
})
export class CategoriasComponent implements OnInit {
  categorias: CategoriaProducto[] = [];
  categoriasFiltradas: CategoriaProducto[] = [];
  cargando: boolean = false;
  guardando: boolean = false;
  busqueda: string = '';

  coloresPreset = CATEGORIA_COLORES_PRESET;
  iconosPreset = CATEGORIA_ICONOS_PRESET;

  formCat: FormGroup;
  editandoId: number | null = null;

  constructor(
    private fb: FormBuilder,
    private categoriasService: CategoriasService
  ) {
    this.formCat = this.fb.group({
      nombre: ['', [Validators.required, Validators.maxLength(100)]],
      descripcion: ['', [Validators.maxLength(255)]],
      color: ['#0b1e3d'],
      icono: ['bi-tag-fill'],
      orden: [1, [Validators.min(0)]],
      mostrar_en_menu: [true],
      activo: [true]
    });
  }

  ngOnInit(): void {
    this.listarCategorias();
  }

  listarCategorias(): void {
    this.cargando = true;
    this.categoriasService.listarCategorias(false, false).subscribe({
      next: (res: any) => {
        this.cargando = false;
        this.categorias = res?.success ? (res.data || []) : [];
        this.aplicarFiltro();
      },
      error: (err) => {
        this.cargando = false;
        console.error('Error al listar categorías:', err);
        Swal.fire('Error', err?.error?.message || 'No se pudieron cargar las categorías.', 'error');
      }
    });
  }

  aplicarFiltro(): void {
    const q = this.busqueda.trim().toLowerCase();
    if (!q) {
      this.categoriasFiltradas = [...this.categorias];
      return;
    }
    this.categoriasFiltradas = this.categorias.filter(c =>
      (c.nombre || '').toLowerCase().includes(q) ||
      (c.descripcion || '').toLowerCase().includes(q)
    );
  }

  nuevaCategoria(): void {
    this.editandoId = null;
    const siguienteOrden = this.categorias.length > 0
      ? Math.max(...this.categorias.map(c => Number(c.orden) || 0)) + 1
      : 1;

    this.formCat.reset({
      nombre: '',
      descripcion: '',
      color: '#0b1e3d',
      icono: 'bi-tag-fill',
      orden: siguienteOrden,
      mostrar_en_menu: true,
      activo: true
    });
  }

  editarCategoria(cat: CategoriaProducto): void {
    this.editandoId = cat.id;
    this.formCat.reset({
      nombre: cat.nombre,
      descripcion: cat.descripcion || '',
      color: cat.color || '#0b1e3d',
      icono: cat.icono || 'bi-tag-fill',
      orden: cat.orden ?? 0,
      mostrar_en_menu: cat.mostrar_en_menu !== false,
      activo: cat.activo !== false
    });
  }

  seleccionarColor(color: string): void {
    this.formCat.patchValue({ color });
  }

  seleccionarIcono(icono: string): void {
    this.formCat.patchValue({ icono });
  }

  guardarCategoria(): void {
    if (this.formCat.invalid) {
      this.formCat.markAllAsTouched();
      return;
    }

    this.guardando = true;
    const payload = this.formCat.value;
    const req$ = this.editandoId
      ? this.categoriasService.actualizarCategoria(this.editandoId, payload)
      : this.categoriasService.crearCategoria(payload);

    req$.subscribe({
      next: (res: any) => {
        this.guardando = false;
        if (res && res.success) {
          const el = document.getElementById('categoriaModal');
          if (el) bootstrap.Modal.getInstance(el)?.hide();
          Swal.fire({
            icon: 'success',
            title: this.editandoId ? 'Categoría actualizada' : 'Categoría creada',
            showConfirmButton: false,
            timer: 1400
          });
          this.listarCategorias();
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo guardar la categoría.', 'warning');
        }
      },
      error: (err) => {
        this.guardando = false;
        Swal.fire('Error', err?.error?.message || 'No se pudo guardar la categoría.', 'error');
      }
    });
  }

  eliminarCategoria(cat: CategoriaProducto): void {
    const count = Number(cat.productos_count || 0);
    const detalle = count > 0
      ? `Tiene <strong>${count} producto(s)</strong> asignados. Esos productos no se eliminarán, solo quedarán "Sin categoría".`
      : 'Esta acción eliminará la categoría permanentemente.';

    Swal.fire({
      title: `¿Eliminar "${cat.nombre}"?`,
      html: detalle,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (!result.isConfirmed) return;
      this.categoriasService.eliminarCategoria(cat.id).subscribe({
        next: (res: any) => {
          if (res && res.success) {
            Swal.fire({
              icon: 'success',
              title: 'Categoría eliminada',
              showConfirmButton: false,
              timer: 1300
            });
            this.listarCategorias();
          } else {
            Swal.fire('Atención', res?.message || 'No se pudo eliminar.', 'warning');
          }
        },
        error: (err) => {
          Swal.fire('Error', err?.error?.message || 'Error al eliminar la categoría.', 'error');
        }
      });
    });
  }
}
