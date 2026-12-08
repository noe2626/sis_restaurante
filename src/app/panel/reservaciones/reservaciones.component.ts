import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import Swal from 'sweetalert2';
import { ReservacionesService } from '../../services/reservaciones.service';
import { MesasService } from '../../services/mesas.service';
import { ClientesService } from '../../services/clientes.service';

declare var bootstrap: any;

@Component({
  selector: 'app-reservaciones',
  templateUrl: './reservaciones.component.html',
  styleUrl: './reservaciones.component.css'
})
export class ReservacionesComponent implements OnInit {
  idSucursal: number = 0;
  sucursalNombre: string = '';

  reservaciones: any[] = [];
  mesas: any[] = [];
  clientes: any[] = [];

  resumen = {
    total: 0,
    pendientes: 0,
    confirmadas: 0,
    en_mesa: 0,
    completadas: 0,
    canceladas: 0,
    personas_activas: 0
  };

  // Filtros
  rangoRapido: 'hoy' | 'manana' | 'semana' | 'mes' | 'personalizado' = 'hoy';
  fechaInicio: string = '';
  fechaFin: string = '';
  estatusFiltro: string = 'todos';
  busqueda: string = '';

  cargando: boolean = false;
  guardando: boolean = false;
  isEditing: boolean = false;

  formReservacion: FormGroup;

  constructor(
    private fb: FormBuilder,
    private reservacionesService: ReservacionesService,
    private mesasService: MesasService,
    private clientesService: ClientesService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    this.formReservacion = this.fb.group({
      id: [null],
      idCliente: [null],
      nombre_cliente: ['', [Validators.required, Validators.maxLength(120)]],
      telefono: ['', [Validators.maxLength(30)]],
      fecha: ['', Validators.required],
      hora: ['19:00', Validators.required],
      personas: [2, [Validators.required, Validators.min(1), Validators.max(500)]],
      idMesa: [null],
      estatus: ['pendiente', Validators.required],
      notas: ['', [Validators.maxLength(1000)]]
    });
  }

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.idSucursal = parseInt(localStorage.getItem('idSucursal') || '0', 10);
      this.sucursalNombre = localStorage.getItem('sucursal') || '';
      this.aplicarRangoRapido('hoy', false);
      if (this.idSucursal) {
        this.cargarMesas();
        this.cargarClientes();
        this.cargarReservaciones();
      }
    }
  }

  private toLocalDateStr(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  aplicarRangoRapido(rango: 'hoy' | 'manana' | 'semana' | 'mes', recargar: boolean = true): void {
    this.rangoRapido = rango;
    const hoy = new Date();
    if (rango === 'hoy') {
      const f = this.toLocalDateStr(hoy);
      this.fechaInicio = f;
      this.fechaFin = f;
    } else if (rango === 'manana') {
      const m = new Date(hoy);
      m.setDate(m.getDate() + 1);
      const f = this.toLocalDateStr(m);
      this.fechaInicio = f;
      this.fechaFin = f;
    } else if (rango === 'semana') {
      const fin = new Date(hoy);
      fin.setDate(fin.getDate() + 6);
      this.fechaInicio = this.toLocalDateStr(hoy);
      this.fechaFin = this.toLocalDateStr(fin);
    } else if (rango === 'mes') {
      const ini = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
      const fin = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);
      this.fechaInicio = this.toLocalDateStr(ini);
      this.fechaFin = this.toLocalDateStr(fin);
    }
    if (recargar) {
      this.cargarReservaciones();
    }
  }

  onFechaManualChange(): void {
    this.rangoRapido = 'personalizado';
    if (this.fechaInicio && this.fechaFin && this.fechaFin < this.fechaInicio) {
      this.fechaFin = this.fechaInicio;
    }
    this.cargarReservaciones();
  }

  cargarMesas(): void {
    this.mesasService.listarMesas(this.idSucursal, true).subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.mesas = res.data || [];
        }
      },
      error: (err) => console.error('Error al cargar mesas:', err)
    });
  }

  cargarClientes(): void {
    this.clientesService.listarClientes().subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.clientes = (res.data || []).filter((c: any) => c.id !== 1);
        } else if (Array.isArray(res)) {
          this.clientes = res.filter((c: any) => c.id !== 1);
        }
      },
      error: (err) => console.error('Error al cargar clientes:', err)
    });
  }

  cargarReservaciones(): void {
    if (!this.idSucursal) return;
    this.cargando = true;
    this.reservacionesService.listarReservaciones({
      idSucursal: this.idSucursal,
      fecha_inicio: this.fechaInicio,
      fecha_fin: this.fechaFin,
      estatus: this.estatusFiltro,
      q: this.busqueda
    }).subscribe({
      next: (res: any) => {
        this.cargando = false;
        if (res && res.success) {
          this.reservaciones = res.data || [];
          if (res.resumen) {
            this.resumen = res.resumen;
          }
        }
      },
      error: (err) => {
        this.cargando = false;
        console.error('Error al cargar reservaciones:', err);
        Swal.fire('Error', err.error?.message || 'No se pudieron cargar las reservaciones.', 'error');
      }
    });
  }

  abrirModalNueva(): void {
    this.isEditing = false;
    const fechaDefault = this.fechaInicio || this.toLocalDateStr(new Date());
    const ahora = new Date();
    const horaSiguiente = String(Math.min(23, ahora.getHours() + 1)).padStart(2, '0') + ':00';

    this.formReservacion.reset({
      id: null,
      idCliente: null,
      nombre_cliente: '',
      telefono: '',
      fecha: fechaDefault,
      hora: horaSiguiente,
      personas: 2,
      idMesa: null,
      estatus: 'pendiente',
      notas: ''
    });

    this.mostrarModal('reservacionModal');
  }

  abrirModalEditar(res: any): void {
    this.isEditing = true;
    this.formReservacion.reset({
      id: res.id,
      idCliente: res.idCliente || null,
      nombre_cliente: res.nombre_cliente || '',
      telefono: res.telefono || '',
      fecha: res.fecha || '',
      hora: res.hora || '19:00',
      personas: res.personas || 2,
      idMesa: res.idMesa || null,
      estatus: res.estatus || 'pendiente',
      notas: res.notas || ''
    });

    this.mostrarModal('reservacionModal');
  }

  onClienteRegistradoChange(idCliente: number | null): void {
    if (!idCliente) return;
    const cli = this.clientes.find((c) => c.id === idCliente);
    if (cli) {
      this.formReservacion.patchValue({
        nombre_cliente: cli.nombre || '',
        telefono: cli.telefono || this.formReservacion.value.telefono || ''
      });
    }
  }

  guardarReservacion(): void {
    if (this.formReservacion.invalid) {
      this.formReservacion.markAllAsTouched();
      return;
    }

    const v = this.formReservacion.value;
    const payload: any = {
      id: v.id || undefined,
      idSucursal: this.idSucursal,
      idCliente: v.idCliente || null,
      nombre_cliente: (v.nombre_cliente || '').trim(),
      telefono: (v.telefono || '').trim() || null,
      fecha: v.fecha,
      hora: v.hora,
      personas: Number(v.personas) || 1,
      idMesa: v.idMesa || null,
      estatus: v.estatus || 'pendiente',
      notas: (v.notas || '').trim() || null
    };

    const eraEdicion = this.isEditing;
    this.guardando = true;
    this.reservacionesService.guardarReservacion(payload).subscribe({
      next: (res: any) => {
        this.guardando = false;
        if (res && res.success) {
          this.cargarReservaciones();
          // Regla CRUD: cerrar modal al crear, mantener abierto al editar
          if (!eraEdicion) {
            this.ocultarModal('reservacionModal');
          }
          Swal.fire({
            icon: 'success',
            title: eraEdicion ? 'Reservación actualizada' : 'Reservación creada',
            text: res.message || '',
            showConfirmButton: false,
            timer: 1500
          });
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo guardar la reservación.', 'warning');
        }
      },
      error: (err) => {
        this.guardando = false;
        Swal.fire('Error', err.error?.message || 'Error al guardar la reservación.', 'error');
      }
    });
  }

  cambiarEstatusRapido(res: any, nuevoEstatus: string): void {
    this.reservacionesService.cambiarEstatus(res.id, nuevoEstatus).subscribe({
      next: (resp: any) => {
        if (resp && resp.success) {
          this.cargarReservaciones();
        } else {
          Swal.fire('Atención', resp?.message || 'No se pudo cambiar el estatus.', 'warning');
        }
      },
      error: (err) => {
        Swal.fire('Error', err.error?.message || 'Error al actualizar estatus.', 'error');
      }
    });
  }

  eliminarReservacion(res: any): void {
    Swal.fire({
      title: '¿Eliminar reservación?',
      text: `Se eliminará la reservación de "${res.nombre_cliente}" (${res.fecha} ${res.hora}).`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        this.reservacionesService.eliminarReservacion(res.id).subscribe({
          next: (resp: any) => {
            if (resp && resp.success) {
              this.cargarReservaciones();
              Swal.fire({
                icon: 'success',
                title: 'Eliminada',
                showConfirmButton: false,
                timer: 1300
              });
            } else {
              Swal.fire('Atención', resp?.message || 'No se pudo eliminar.', 'warning');
            }
          },
          error: (err) => {
            Swal.fire('Error', err.error?.message || 'Error al eliminar la reservación.', 'error');
          }
        });
      }
    });
  }

  getEstatusLabel(estatus: string): string {
    switch (estatus) {
      case 'pendiente': return 'Pendiente';
      case 'confirmada': return 'Confirmada';
      case 'en_mesa': return 'En mesa';
      case 'completada': return 'Completada';
      case 'cancelada': return 'Cancelada';
      case 'no_show': return 'No asistió';
      default: return estatus;
    }
  }

  getEstatusBadgeClass(estatus: string): string {
    switch (estatus) {
      case 'pendiente': return 'bg-warning text-dark';
      case 'confirmada': return 'bg-primary text-white';
      case 'en_mesa': return 'bg-success text-white';
      case 'completada': return 'bg-secondary-subtle text-secondary border';
      case 'cancelada': return 'bg-danger-subtle text-danger border border-danger-subtle';
      case 'no_show': return 'bg-dark-subtle text-dark border';
      default: return 'bg-light text-dark';
    }
  }

  trackById(_index: number, item: any): number {
    return item.id;
  }

  private mostrarModal(id: string): void {
    const el = document.getElementById(id);
    if (el) {
      const modal = bootstrap.Modal.getOrCreateInstance(el);
      modal.show();
    }
  }

  private ocultarModal(id: string): void {
    const el = document.getElementById(id);
    if (el) {
      const modal = bootstrap.Modal.getInstance(el);
      modal?.hide();
    }
  }
}
