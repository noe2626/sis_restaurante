import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import Swal from 'sweetalert2';
import { ConfiguracionSistema, ConfiguracionSistemaService } from '../../services/configuracion-sistema.service';

@Component({
  selector: 'app-configuracion-sistema',
  templateUrl: './configuracion-sistema.component.html',
  styleUrl: './configuracion-sistema.component.css'
})
export class ConfiguracionSistemaComponent implements OnInit {
  formConfig: FormGroup;
  cargando: boolean = false;
  guardando: boolean = false;

  logoTipo: 'ninguno' | 'servidor' | 'url' = 'ninguno';
  logoUrlInput: string = '';
  archivoLogoSeleccionado: File | null = null;
  logoPreview: string | null = null;
  logoPreviewError: boolean = false;
  logoActualServidor: string | null = null;

  constructor(
    private fb: FormBuilder,
    private configService: ConfiguracionSistemaService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    this.formConfig = this.fb.group({
      nombre_negocio: ['Mi Restaurante', [Validators.required, Validators.maxLength(120)]],
      subtitulo_login: ['PUNTO DE VENTA', [Validators.maxLength(120)]],
      rfc: ['', [Validators.maxLength(30)]],
      ticket_mensaje_pie: ['¡Gracias por su preferencia!\nVuelve pronto', [Validators.maxLength(500)]],
      ticket_mostrar_logo: [true],
      ancho_ticket_px: [170, [Validators.required, Validators.min(140), Validators.max(320)]],
      minutos_aviso_reservacion: [60, [Validators.required, Validators.min(5), Validators.max(480)]],
      intervalo_sync_segundos: [30, [Validators.required, Validators.min(10), Validators.max(300)]]
    });
  }

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.cargar();
    }
  }

  cargar(): void {
    this.cargando = true;
    this.configService.cargarConfiguracion().subscribe({
      next: (res: any) => {
        this.cargando = false;
        if (res && res.success && res.data) {
          this.poblarFormulario(res.data);
        }
      },
      error: (err) => {
        this.cargando = false;
        console.error('Error al cargar configuración del sistema:', err);
        this.poblarFormulario(this.configService.getConfigSync());
      }
    });
  }

  private poblarFormulario(cfg: ConfiguracionSistema): void {
    this.formConfig.patchValue({
      nombre_negocio: cfg.nombre_negocio || 'Mi Restaurante',
      subtitulo_login: cfg.subtitulo_login || 'PUNTO DE VENTA',
      rfc: cfg.rfc || '',
      ticket_mensaje_pie: cfg.ticket_mensaje_pie || '',
      ticket_mostrar_logo: cfg.ticket_mostrar_logo !== false,
      ancho_ticket_px: cfg.ancho_ticket_px || 170,
      minutos_aviso_reservacion: cfg.minutos_aviso_reservacion || 60,
      intervalo_sync_segundos: cfg.intervalo_sync_segundos || 30
    });

    this.archivoLogoSeleccionado = null;
    this.logoPreviewError = false;
    this.logoActualServidor = cfg.logo || null;

    if (!cfg.logo) {
      this.logoTipo = 'ninguno';
      this.logoUrlInput = '';
      this.logoPreview = null;
    } else if (/^https?:\/\//i.test(cfg.logo)) {
      this.logoTipo = 'url';
      this.logoUrlInput = cfg.logo;
      this.logoPreview = this.configService.resolveLogoUrl(cfg.logo);
    } else {
      this.logoTipo = 'servidor';
      this.logoUrlInput = '';
      this.logoPreview = this.configService.resolveLogoUrl(cfg.logo);
    }
  }

  onLogoTipoChange(tipo: 'ninguno' | 'servidor' | 'url'): void {
    this.logoTipo = tipo;
    this.logoPreviewError = false;
    if (tipo === 'ninguno') {
      this.archivoLogoSeleccionado = null;
      this.logoUrlInput = '';
      this.logoPreview = null;
    } else if (tipo === 'url') {
      this.archivoLogoSeleccionado = null;
      this.logoPreview = this.configService.resolveLogoUrl(this.logoUrlInput);
    } else if (tipo === 'servidor') {
      if (this.archivoLogoSeleccionado) {
        const reader = new FileReader();
        reader.onload = () => { this.logoPreview = reader.result as string; };
        reader.readAsDataURL(this.archivoLogoSeleccionado);
      } else if (this.logoActualServidor && !/^https?:\/\//i.test(this.logoActualServidor)) {
        this.logoPreview = this.configService.resolveLogoUrl(this.logoActualServidor);
      } else {
        this.logoPreview = null;
      }
    }
  }

  onLogoUrlInputChange(): void {
    this.logoPreviewError = false;
    this.logoPreview = this.configService.resolveLogoUrl(this.logoUrlInput);
  }

  onArchivoLogoSeleccionado(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    if (!file.type.startsWith('image/')) {
      Swal.fire('Archivo inválido', 'Por favor selecciona una imagen (PNG, JPG o WebP).', 'warning');
      input.value = '';
      return;
    }

    this.comprimirLogo(file).then((archivoComprimido) => {
      this.archivoLogoSeleccionado = archivoComprimido;
      this.logoPreviewError = false;
      const reader = new FileReader();
      reader.onload = () => {
        this.logoPreview = reader.result as string;
      };
      reader.readAsDataURL(archivoComprimido);
    }).catch(() => {
      this.archivoLogoSeleccionado = file;
      const reader = new FileReader();
      reader.onload = () => {
        this.logoPreview = reader.result as string;
      };
      reader.readAsDataURL(file);
    });
  }

  private comprimirLogo(file: File): Promise<File> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const maxDim = 500;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject();
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Conservar PNG para transparencia en logos
        const outType = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
        const ext = outType === 'image/jpeg' ? 'jpg' : 'png';
        canvas.toBlob((blob) => {
          if (!blob) {
            reject();
            return;
          }
          resolve(new File([blob], `logo.${ext}`, { type: outType }));
        }, outType, 0.9);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject();
      };
      img.src = url;
    });
  }

  guardar(): void {
    if (this.formConfig.invalid) {
      this.formConfig.markAllAsTouched();
      return;
    }

    if (this.logoTipo === 'url' && this.logoUrlInput.trim() && !/^https?:\/\//i.test(this.logoUrlInput.trim())) {
      Swal.fire('URL inválida', 'La URL del logo debe comenzar con http:// o https://', 'warning');
      return;
    }

    const v = this.formConfig.value;
    let tipoEnvio: 'mantener' | 'ninguno' | 'url' | 'servidor' = this.logoTipo;
    if (this.logoTipo === 'servidor' && !this.archivoLogoSeleccionado) {
      tipoEnvio = this.logoActualServidor && !/^https?:\/\//i.test(this.logoActualServidor) ? 'mantener' : 'ninguno';
    }

    const payload = {
      ...v,
      logo_tipo: tipoEnvio,
      logo_url: this.logoUrlInput.trim()
    };

    this.guardando = true;
    this.configService.guardarConfiguracion(payload, this.archivoLogoSeleccionado).subscribe({
      next: (res: any) => {
        this.guardando = false;
        if (res && res.success && res.data) {
          this.poblarFormulario(res.data);
          Swal.fire({
            icon: 'success',
            title: 'Configuración guardada',
            text: 'Los cambios de marca, logo y parámetros ya están activos en todo el sistema.',
            showConfirmButton: false,
            timer: 1800
          });
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo guardar la configuración.', 'warning');
        }
      },
      error: (err) => {
        this.guardando = false;
        Swal.fire('Error', err.error?.message || 'Error al guardar la configuración del sistema.', 'error');
      }
    });
  }
}
