import { Component, Inject, OnInit, PLATFORM_ID, ViewChild } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatPaginator } from '@angular/material/paginator';
import { MatTableDataSource } from '@angular/material/table';
import CryptoJS from 'crypto-js';
import Swal from 'sweetalert2';
import { environment } from '../../../environments/environment';
import { MesasService } from '../../services/mesas.service';
import { SucursalesService } from '../../services/sucursales.service';

@Component({
  selector: 'app-mesas',
  templateUrl: './mesas.component.html',
  styleUrl: './mesas.component.css'
})
export class MesasComponent implements OnInit {
  mesas: any[] = [];
  sucursales: any[] = [];
  displayedColumns: string[] = ['nombre', 'sucursal', 'capacidad', 'activo', 'acciones'];
  dataSource = new MatTableDataSource<any>([]);
  totalItems = 0;
  @ViewChild(MatPaginator) paginator: MatPaginator | null = null;

  formMesa: FormGroup;
  roleId: number = 0;
  idSucursalActual: number = 0;

  constructor(
    private fb: FormBuilder,
    private mesasService: MesasService,
    private sucursalesService: SucursalesService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    this.formMesa = this.fb.group({
      id: [null],
      idSucursal: [null, Validators.required],
      nombre: ['', [Validators.required, Validators.maxLength(100)]],
      capacidad: [4, [Validators.min(1), Validators.max(500)]],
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
          console.error('Error decrypting role in mesas:', e);
        }
      }
    }

    this.listarSucursales();
    this.listarMesas();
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

  listarMesas(): void {
    const filterSuc = (this.roleId === 2 || this.roleId === 6) ? this.idSucursalActual : null;
    this.mesasService.listarMesas(filterSuc).subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.mesas = res.data || [];
          this.dataSource.data = this.mesas;
          this.dataSource.paginator = this.paginator;
          this.totalItems = this.mesas.length;
        }
      },
      error: (err) => {
        console.error('Error al listar mesas:', err);
        Swal.fire('Error', 'No se pudieron cargar las mesas.', 'error');
      }
    });
  }

  onSearch(event: Event): void {
    const term = (event.target as HTMLInputElement).value.trim().toLowerCase();
    const filtradas = this.mesas.filter(
      (m) =>
        (m.nombre && m.nombre.toLowerCase().includes(term)) ||
        (m.sucursal?.nombre && m.sucursal.nombre.toLowerCase().includes(term))
    );
    this.dataSource.data = filtradas;
    this.totalItems = filtradas.length;
    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  nuevaMesa(): void {
    this.formMesa.reset({
      id: null,
      idSucursal: this.idSucursalActual || null,
      nombre: '',
      capacidad: 4,
      activo: true
    });
    if ((this.roleId === 2 || this.roleId === 6)) {
      this.formMesa.get('idSucursal')?.disable();
    } else {
      this.formMesa.get('idSucursal')?.enable();
    }
  }

  setEditar(mesa: any): void {
    this.formMesa.reset({
      id: mesa.id,
      idSucursal: mesa.idSucursal,
      nombre: mesa.nombre,
      capacidad: mesa.capacidad,
      activo: mesa.activo === true || mesa.activo === 1
    });
    if ((this.roleId === 2 || this.roleId === 6)) {
      this.formMesa.get('idSucursal')?.disable();
    } else {
      this.formMesa.get('idSucursal')?.enable();
    }
  }

  guardar(): void {
    if (this.formMesa.invalid) {
      this.formMesa.markAllAsTouched();
      return;
    }

    const payload = this.formMesa.getRawValue();
    const esCreacion = !payload.id;

    this.mesasService.guardarMesa(payload).subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.listarMesas();
          Swal.fire({
            icon: 'success',
            title: esCreacion ? 'Mesa creada' : 'Mesa actualizada',
            showConfirmButton: false,
            timer: 1500
          });
          if (esCreacion) {
            const closeBtn = document.querySelector('#mesasModal [data-bs-dismiss="modal"]') as HTMLElement | null;
            closeBtn?.click();
            this.nuevaMesa();
          }
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo guardar la mesa.', 'warning');
        }
      },
      error: (err) => {
        console.error('Error al guardar mesa:', err);
        Swal.fire('Error', err.error?.message || 'Error del servidor al guardar la mesa.', 'error');
      }
    });
  }

  eliminar(mesa: any): void {
    Swal.fire({
      title: '¿Eliminar mesa?',
      text: `Se eliminará "${mesa.nombre}". El historial de comandas anteriores se conservará.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        this.mesasService.eliminarMesa(mesa.id).subscribe({
          next: (res: any) => {
            if (res && res.success) {
              this.listarMesas();
              Swal.fire({
                icon: 'success',
                title: 'Mesa eliminada',
                showConfirmButton: false,
                timer: 1500
              });
            } else {
              Swal.fire('Atención', res?.message || 'No se pudo eliminar la mesa.', 'warning');
            }
          },
          error: (err) => {
            console.error('Error al eliminar mesa:', err);
            Swal.fire('Error', 'Error del servidor al eliminar la mesa.', 'error');
          }
        });
      }
    });
  }
}
