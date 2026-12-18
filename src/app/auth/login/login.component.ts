import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { ConfiguracionSistemaService } from '../../services/configuracion-sistema.service';
import { PermisosService } from '../../services/permisos.service';
import { AsistenciaService, TerminalKioscoInfo } from '../../services/asistencia.service';
import CryptoJS from 'crypto-js'
import { environment } from '../../../environments/environment';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent implements OnInit, OnDestroy {
  loginForm: FormGroup ;
  errorMessage: string = '';
  loading: boolean = false;
  nombreNegocio: string = 'Mi Restaurante';
  subtituloLogin: string = 'PUNTO DE VENTA';
  logoUrl: string | null = null;
  logoError: boolean = false;
  terminalChecador$: Observable<TerminalKioscoInfo | null>;
  private configSub: Subscription | null = null;

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private authService: AuthService,
    private configService: ConfiguracionSistemaService,
    private permisosService: PermisosService,
    private asistenciaService: AsistenciaService
  ) {
    this.terminalChecador$ = this.asistenciaService.terminalAutorizada$;
    this.loginForm = this.fb.group({
      user: ['', Validators.required],
      password: ['', Validators.required]
    });
  }

  ngOnInit(): void {
    this.asistenciaService.verificarTerminalLocal().subscribe({ error: () => {} });
    this.configSub = this.configService.config$.subscribe((cfg) => {
      this.nombreNegocio = cfg.nombre_negocio || 'Mi Restaurante';
      this.subtituloLogin = cfg.subtitulo_login || 'PUNTO DE VENTA';
      this.logoUrl = cfg.logo_url_resuelta || null;
      this.logoError = false;
    });
  }

  ngOnDestroy(): void {
    if (this.configSub) {
      this.configSub.unsubscribe();
    }
  }

  abrirChecadorKiosco(): void {
    this.asistenciaService.abrirVentanaKiosco();
  }

  onSubmit(): void {
    if (this.loginForm.invalid) return;
    this.loading = true;
    this.authService.login(this.loginForm.value).subscribe({
      next: (data:any) => {
        this.loading = false;
        if (data.success) {
          const encryptedIdUsuario = CryptoJS.AES.encrypt(data.data.id.toString(), environment.secretKey).toString();
          const encryptedIdTipo = CryptoJS.AES.encrypt(data.data.idTipo.toString(), environment.secretKey).toString();
          localStorage.setItem('userToken',data.data.token);
          localStorage.setItem('idUsuario',encryptedIdUsuario);
          localStorage.setItem('idTipo', encryptedIdTipo);
          localStorage.setItem('userName', data.data.name || '');
          this.permisosService.savePermisos(data.data.permisos || []);
          this.router.navigate(['sucursales'])
        } else {
          Swal.fire({
            icon: 'error',
            title: 'Error de Inicio de Sesión',
            text: data.message || 'Usuario o contraseña incorrectos.',
            confirmButtonText: 'Entendido',
            confirmButtonColor: '#3085d6'
          });
        }
      },
      error: (err: any) => { 
        this.loading = false;
        Swal.fire({
          icon: 'error',
          title: 'Error de Conexión',
          text: err.error?.message || 'Error al iniciar sesión, intente más tarde.',
          confirmButtonText: 'Entendido',
          confirmButtonColor: '#3085d6'
        });
      },
    });
  }

}
