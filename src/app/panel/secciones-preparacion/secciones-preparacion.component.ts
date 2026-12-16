import { Component, Inject, OnInit, PLATFORM_ID, ViewChild } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatPaginator } from '@angular/material/paginator';
import { MatTableDataSource } from '@angular/material/table';
import CryptoJS from 'crypto-js';
import Swal from 'sweetalert2';
import { environment } from '../../../environments/environment';
import { SeccionesPreparacionService } from '../../services/secciones-preparacion.service';
import { SucursalesService } from '../../services/sucursales.service';

@Component({
  selector: 'app-secciones-preparacion',
  templateUrl: './secciones-preparacion.component.html',
  styleUrl: './secciones-preparacion.component.css'
})
export class SeccionesPreparacionComponent implements OnInit {
  secciones: any[] = [];
  sucursales: any[] = [];
  displayedColumns: string[] = ['nombre', 'alcance', 'activo', 'acciones'];
  dataSource = new MatTableDataSource<any>([]);
  totalItems = 0;
  @ViewChild(MatPaginator) paginator: MatPaginator | null = null;

  formSeccion: FormGroup;
  roleId: number = 0;
  idSucursalActual: number = 0;

  constructor(
    private fb: FormBuilder,
    private seccionesService: SeccionesPreparacionService,
    private sucursalesService: SucursalesService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    this.formSeccion = this.fb.group({
      id: [null],
      nombre: ['', [Validators.required, Validators.maxLength(100)]],
      idSucursal: [0],
      activo: [true]
    });
  }

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.idSucursalActual = parseInt(localStorage.getItem('idSucursal') || '0', 10);
      const encryptedIdTipo = localStorage.getItem('idTipo') || '';
      if (encryptedIdTipo) {
        try {
          this.roleId = parseInt(
            CryptoJS.AES.decrypt(encryptedIdTipo, environment.secretKey).toString(CryptoJS.enc.Utf8),
            10
          );
        } catch (e) {
          console.error('Error decrypting role in secciones:', e);
        }
      }
    }

    this.listarSucursales();
    this.listarSecciones();
  }

  listarSucursales(): void {
    this.sucursalesService.getSucursalesByUsuario().subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.sucursales = res.data || [];
        }
      },
      error: (err) => console.error('Error al cargar sucursales:', err)
    });
  }

  listarSecciones(): void {
    this.seccionesService.listarSecciones().subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.secciones = res.data || [];
          this.dataSource.data = this.secciones;
          this.dataSource.paginator = this.paginator;
          this.totalItems = this.secciones.length;
        }
      },
      error: (err) => {
        console.error('Error al listar secciones:', err);
        Swal.fire('Error', 'No se pudieron cargar las secciones de preparación.', 'error');
      }
    });
  }

  onSearch(event: Event): void {
    const term = (event.target as HTMLInputElement).value.trim().toLowerCase();
    const filtradas = this.secciones.filter(
      (s) =>
        (s.nombre && s.nombre.toLowerCase().includes(term)) ||
        (s.sucursal?.nombre && s.sucursal.nombre.toLowerCase().includes(term)) ||
        (!s.idSucursal && 'global'.includes(term))
    );
    this.dataSource.data = filtradas;
    this.totalItems = filtradas.length;
    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  nuevaSeccion(): void {
    this.formSeccion.reset({
      id: null,
      nombre: '',
      idSucursal: (this.roleId === 2 || this.roleId === 6) ? this.idSucursalActual : 0,
      activo: true
    });
    if ((this.roleId === 2 || this.roleId === 6)) {
      this.formSeccion.get('idSucursal')?.disable();
    } else {
      this.formSeccion.get('idSucursal')?.enable();
    }
  }

  setEditar(sec: any): void {
    this.formSeccion.reset({
      id: sec.id,
      nombre: sec.nombre,
      idSucursal: sec.idSucursal ? sec.idSucursal : 0,
      activo: sec.activo === true || sec.activo === 1
    });
    if ((this.roleId === 2 || this.roleId === 6)) {
      this.formSeccion.get('idSucursal')?.disable();
    } else {
      this.formSeccion.get('idSucursal')?.enable();
    }
  }

  puedeEditar(sec: any): boolean {
    if (Number(sec.id) === 1) return false; // Cocina por default protegida
    if ((this.roleId === 2 || this.roleId === 6) && !sec.idSucursal) return false; // Supervisor no edita globales
    return true;
  }

  guardar(): void {
    if (this.formSeccion.invalid) {
      this.formSeccion.markAllAsTouched();
      return;
    }

    const raw = this.formSeccion.getRawValue();
    const payload = {
      ...raw,
      idSucursal: raw.idSucursal === 0 || raw.idSucursal === '0' ? null : raw.idSucursal
    };
    const esCreacion = !payload.id;

    this.seccionesService.guardarSeccion(payload).subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.listarSecciones();
          Swal.fire({
            icon: 'success',
            title: esCreacion ? 'Sección creada' : 'Sección actualizada',
            showConfirmButton: false,
            timer: 1500
          });
          if (esCreacion) {
            const closeBtn = document.querySelector('#seccionesModal [data-bs-dismiss="modal"]') as HTMLElement | null;
            closeBtn?.click();
            this.nuevaSeccion();
          }
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo guardar la sección.', 'warning');
        }
      },
      error: (err) => {
        console.error('Error al guardar sección:', err);
        Swal.fire('Error', err.error?.message || 'Error del servidor al guardar la sección.', 'error');
      }
    });
  }

  eliminar(sec: any): void {
    if (!this.puedeEditar(sec)) return;

    Swal.fire({
      title: '¿Eliminar sección?',
      text: `Se eliminará "${sec.nombre}". Los productos asignados a ella quedarán sin sección hasta reasignarlos.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        this.seccionesService.eliminarSeccion(sec.id).subscribe({
          next: (res: any) => {
            if (res && res.success) {
              this.listarSecciones();
              Swal.fire({
                icon: 'success',
                title: 'Sección eliminada',
                showConfirmButton: false,
                timer: 1500
              });
            } else {
              Swal.fire('Atención', res?.message || 'No se pudo eliminar la sección.', 'warning');
            }
          },
          error: (err) => {
            console.error('Error al eliminar sección:', err);
            Swal.fire('Error', 'Error del servidor al eliminar la sección.', 'error');
          }
        });
      }
    });
  }
}
