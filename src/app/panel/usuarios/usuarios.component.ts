import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { UsersService } from '../../services/users.service';
import { SeccionesPreparacionService } from '../../services/secciones-preparacion.service';
import { PERMISOS_CATALOGO, PERMISOS_FLAT, PermisoGrupo } from '../../services/permisos.service';
import Swal from 'sweetalert2';

declare var bootstrap: any;

@Component({
  selector: 'app-usuarios',
  templateUrl: './usuarios.component.html',
  styleUrl: './usuarios.component.css'
})
export class UsuariosComponent implements OnInit {
  usuarios: any[] = [];
  roles: any[] = [];
  sucursales: any[] = [];
  secciones: any[] = [];
  loading: boolean = true;
  searchText: string = '';

  get usuariosFiltrados(): any[] {
    if (!this.searchText.trim()) {
      return this.usuarios;
    }
    const text = this.searchText.toLowerCase().trim();
    return this.usuarios.filter(u => 
      u.name.toLowerCase().includes(text) || 
      u.user.toLowerCase().includes(text) || 
      (u.role && u.role.nombre.toLowerCase().includes(text))
    );
  }

  userForm: FormGroup;
  isEditMode: boolean = false;
  selectedUserId: number | null = null;
  usuarioTienePin: boolean = false;
  selectedSucursales: number[] = [];
  selectedPermisos: string[] = [];
  readonly permisosCatalogo: PermisoGrupo[] = PERMISOS_CATALOGO;
  readonly totalPermisosDisponibles: number = PERMISOS_FLAT.length;

  get esRolPersonalizado(): boolean {
    return Number(this.userForm.get('idTipo')?.value) === 6;
  }

  get seccionesConTodas(): any[] {
    return [{ id: null, labelCompleto: 'Todas las secciones (sin restricción)' }, ...this.secciones];
  }

  constructor(
    private fb: FormBuilder,
    private usersService: UsersService,
    private seccionesService: SeccionesPreparacionService
  ) {
    this.userForm = this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      user: ['', [Validators.required, Validators.maxLength(255)]],
      password: [''],
      pin_checador: ['', [Validators.pattern(/^(\d{4,6})?$/)]],
      pago_hora: [null, [Validators.min(0)]],
      idTipo: [null, Validators.required],
      idSeccion: [1],
      estatus: [1, Validators.required]
    });
  }

  ngOnInit(): void {
    this.cargarDatos();
  }

  cargarDatos(): void {
    this.loading = true;
    this.usersService.getUsers().subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.usuarios = res.data;
        }
        this.loading = false;
      },
      error: (err) => {
        console.error('Error al cargar usuarios:', err);
        Swal.fire('Error', 'No se pudieron cargar los usuarios.', 'error');
        this.loading = false;
      }
    });

    this.usersService.getRoles().subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.roles = res.data;
        }
      },
      error: (err) => {
        console.error('Error al cargar roles:', err);
      }
    });

    this.usersService.getAllSucursales().subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.sucursales = res.data;
        }
      },
      error: (err) => {
        console.error('Error al cargar sucursales:', err);
      }
    });

    this.seccionesService.listarSecciones(null, true).subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.secciones = (res.data || []).map((s: any) => ({
            ...s,
            labelCompleto: s.idSucursal
              ? `${s.nombre} (${s.sucursal?.nombre || 'Sucursal #' + s.idSucursal})`
              : `${s.nombre} (Global)`
          }));
        }
      },
      error: (err) => {
        console.error('Error al cargar secciones de preparación:', err);
      }
    });
  }

  getRoleName(idTipo: number): string {
    const role = this.roles.find(r => r.id === idTipo);
    return role ? role.nombre : 'N/A';
  }

  abrirModalNuevo(): void {
    this.isEditMode = false;
    this.selectedUserId = null;
    this.usuarioTienePin = false;
    this.selectedSucursales = [];
    this.selectedPermisos = [];
    this.userForm.reset({
      name: '',
      user: '',
      password: '',
      pin_checador: '',
      pago_hora: null,
      idTipo: null,
      idSeccion: 1,
      estatus: 1
    });
    
    // Contraseña requerida al crear
    this.userForm.get('password')?.setValidators([Validators.required, Validators.minLength(4)]);
    this.userForm.get('password')?.updateValueAndValidity();

    const modal = new bootstrap.Modal(document.getElementById('usuarioModal'));
    modal.show();
  }

  abrirModalEditar(usuario: any): void {
    this.isEditMode = true;
    this.selectedUserId = usuario.id;
    this.usuarioTienePin = !!usuario.tiene_pin;
    this.selectedSucursales = usuario.sucursales.map((s: any) => s.id);
    this.selectedPermisos = Array.isArray(usuario.permisos) ? [...usuario.permisos] : [];
    
    this.userForm.patchValue({
      name: usuario.name,
      user: usuario.user,
      idTipo: usuario.idTipo,
      idSeccion: Number(usuario.idTipo) === 6 ? (usuario.idSeccion || null) : (usuario.idSeccion || 1),
      password: '', // Vacío por defecto al editar
      pin_checador: '',
      pago_hora: usuario.pago_hora ?? null,
      estatus: usuario.estatus
    });

    // Contraseña opcional al editar
    this.userForm.get('password')?.setValidators([Validators.minLength(4)]);
    this.userForm.get('password')?.updateValueAndValidity();

    const modal = new bootstrap.Modal(document.getElementById('usuarioModal'));
    modal.show();
  }

  onRolChange(rolId: number): void {
    if (Number(rolId) === 6) {
      this.userForm.patchValue({ idSeccion: null });
    } else if (Number(rolId) === 4 && !this.userForm.get('idSeccion')?.value) {
      this.userForm.patchValue({ idSeccion: 1 });
    }
  }

  isPermisoChecked(key: string): boolean {
    return this.selectedPermisos.includes(key);
  }

  onPermisoChange(key: string, event: any): void {
    if (event.target.checked) {
      if (!this.selectedPermisos.includes(key)) {
        this.selectedPermisos.push(key);
      }
    } else {
      this.selectedPermisos = this.selectedPermisos.filter((p) => p !== key);
    }
  }

  isGrupoCompleto(grupo: PermisoGrupo): boolean {
    return grupo.items.every((item) => this.selectedPermisos.includes(item.key));
  }

  isGrupoParcial(grupo: PermisoGrupo): boolean {
    const count = grupo.items.filter((item) => this.selectedPermisos.includes(item.key)).length;
    return count > 0 && count < grupo.items.length;
  }

  onGrupoToggle(grupo: PermisoGrupo, event: any): void {
    const keys = grupo.items.map((i) => i.key);
    if (event.target.checked) {
      for (const k of keys) {
        if (!this.selectedPermisos.includes(k)) {
          this.selectedPermisos.push(k);
        }
      }
    } else {
      this.selectedPermisos = this.selectedPermisos.filter((p) => !keys.includes(p));
    }
  }

  seleccionarTodosPermisos(): void {
    this.selectedPermisos = PERMISOS_FLAT.map((p) => p.key);
  }

  limpiarPermisos(): void {
    this.selectedPermisos = [];
  }

  aplicarPlantillaRol(roleIdBase: number): void {
    this.selectedPermisos = PERMISOS_FLAT
      .filter((p) => p.defaultRoles.includes(roleIdBase))
      .map((p) => p.key);
  }

  getResumenPermisos(usuario: any): string {
    const list: string[] = Array.isArray(usuario?.permisos) ? usuario.permisos : [];
    if (list.length === 0) return 'Sin pantallas asignadas';
    return list
      .map((k) => PERMISOS_FLAT.find((p) => p.key === k)?.label || k)
      .join(', ');
  }

  onSucursalChange(idSucursal: number, event: any): void {
    if (event.target.checked) {
      if (!this.selectedSucursales.includes(idSucursal)) {
        this.selectedSucursales.push(idSucursal);
      }
    } else {
      this.selectedSucursales = this.selectedSucursales.filter(id => id !== idSucursal);
    }
  }

  isSucursalChecked(idSucursal: number): boolean {
    return this.selectedSucursales.includes(idSucursal);
  }

  guardarUsuario(): void {
    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      return;
    }

    const formVal = this.userForm.value;
    const idTipo = Number(formVal.idTipo);

    if (idTipo === 6 && this.selectedPermisos.length === 0) {
      Swal.fire(
        'Permisos requeridos',
        'Selecciona al menos una pantalla o menú para el usuario Personalizado.',
        'warning'
      );
      return;
    }

    let idSeccion: number | null = null;
    if (idTipo === 4) {
      idSeccion = formVal.idSeccion || 1;
    } else if (idTipo === 6 && this.selectedPermisos.includes('preparacion')) {
      idSeccion = formVal.idSeccion || null;
    }

    const payload = {
      ...formVal,
      idSeccion,
      permisos: idTipo === 6 ? this.selectedPermisos : null,
      sucursales: this.selectedSucursales
    };

    if (this.isEditMode && this.selectedUserId) {
      this.usersService.updateUser(this.selectedUserId, payload).subscribe({
        next: (res: any) => {
          if (res && res.success) {
            Swal.fire('Éxito', 'Usuario actualizado correctamente.', 'success');
            this.cargarDatos();
          } else {
            Swal.fire('Error', res.message || 'No se pudo actualizar el usuario.', 'error');
          }
        },
        error: (err) => {
          console.error('Error al actualizar usuario:', err);
          Swal.fire('Error', err.error?.message || 'Error del servidor al actualizar.', 'error');
        }
      });
    } else {
      this.usersService.createUser(payload).subscribe({
        next: (res: any) => {
          if (res && res.success) {
            Swal.fire('Éxito', 'Usuario creado correctamente.', 'success');
            this.cerrarModal();
            this.cargarDatos();
          } else {
            Swal.fire('Error', res.message || 'No se pudo crear el usuario.', 'error');
          }
        },
        error: (err) => {
          console.error('Error al crear usuario:', err);
          Swal.fire('Error', err.error?.message || 'Error del servidor al crear.', 'error');
        }
      });
    }
  }

  cerrarModal(): void {
    const modalElement = document.getElementById('usuarioModal');
    const modal = bootstrap.Modal.getInstance(modalElement);
    if (modal) {
      modal.hide();
    }
  }

  toggleEstatusUsuario(usuario: any): void {
    if (usuario.user === 'admin') {
      Swal.fire('Acción Prohibida', 'El usuario administrador principal (admin) no puede ser desactivado.', 'warning');
      return;
    }

    const nuevoEstado = usuario.estatus === 1 ? 0 : 1;
    const accion = nuevoEstado === 1 ? 'activar/dar de alta' : 'dar de baja';

    Swal.fire({
      title: `¿Quieres ${accion} al usuario?`,
      text: `El usuario "${usuario.name}" cambiará a estado ${nuevoEstado === 1 ? 'activo' : 'inactivo'}.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: nuevoEstado === 1 ? '#28a745' : '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: `Sí, ${accion}`,
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        if (nuevoEstado === 0) {
          // Inactivación lógica usando deleteUser (que hace estatus = 0)
          this.usersService.deleteUser(usuario.id).subscribe({
            next: (res: any) => {
              if (res && res.success) {
                Swal.fire('Éxito', 'El usuario ha sido dado de baja.', 'success');
                this.cargarDatos();
              } else {
                Swal.fire('Error', res.message || 'No se pudo dar de baja al usuario.', 'error');
              }
            },
            error: (err) => {
              console.error('Error al dar de baja:', err);
              Swal.fire('Error', 'Error al dar de baja al usuario.', 'error');
            }
          });
        } else {
          // Reactivación usando updateUser
          const payload = {
            name: usuario.name,
            user: usuario.user,
            idTipo: usuario.idTipo,
            idSeccion: usuario.idSeccion || null,
            permisos: Number(usuario.idTipo) === 6 ? (usuario.permisos || []) : null,
            estatus: 1,
            sucursales: usuario.sucursales.map((s: any) => s.id)
          };
          this.usersService.updateUser(usuario.id, payload).subscribe({
            next: (res: any) => {
              if (res && res.success) {
                Swal.fire('Éxito', 'El usuario ha sido reactivado correctamente.', 'success');
                this.cargarDatos();
              } else {
                Swal.fire('Error', res.message || 'No se pudo reactivar el usuario.', 'error');
              }
            },
            error: (err) => {
              console.error('Error al reactivar:', err);
              Swal.fire('Error', 'Error al reactivar el usuario.', 'error');
            }
          });
        }
      }
    });
  }
}
