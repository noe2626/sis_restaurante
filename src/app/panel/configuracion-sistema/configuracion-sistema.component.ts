import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import Swal from 'sweetalert2';
import { ConfiguracionSistema, ConfiguracionSistemaService } from '../../services/configuracion-sistema.service';
import { AcercaDeBackendInfo, AcercaDeDesktopInfo, RespaldoInfo, RespaldosService } from '../../services/respaldos.service';
import { LocalPrinterConfig, LocalPrinterDevice, PrintService } from '../../services/print.service';
import { CATALOGOS_SAT_DEFAULT, FacturacionService } from '../../services/facturacion.service';
import { AsistenciaService, PantallaConectada } from '../../services/asistencia.service';
import { BloqueoPantallaService } from '../../services/bloqueo-pantalla.service';

@Component({
  selector: 'app-configuracion-sistema',
  templateUrl: './configuracion-sistema.component.html',
  styleUrl: './configuracion-sistema.component.css'
})
export class ConfiguracionSistemaComponent implements OnInit {
  tabActiva: 'general' | 'facturacion' | 'respaldos' | 'acerca' = 'general';

  // Estado de Facturación CFDI 4.0 (Facturama API Web)
  formFacturacion: FormGroup;
  cargandoFacturacion: boolean = false;
  guardandoFacturacion: boolean = false;
  probandoFacturacion: boolean = false;
  tienePasswordFacturacion: boolean = false;
  facturacionHabilitadaActual: boolean = false;
  regimenesFiscales = CATALOGOS_SAT_DEFAULT.regimenes_fiscales;
  resultadoPruebaFact: { ok: boolean; message: string } | null = null;

  formConfig: FormGroup;
  cargando: boolean = false;
  guardando: boolean = false;

  // Estado de Respaldos BD
  cargandoRespaldos: boolean = false;
  exportandoFormato: 'zip' | 'sql' | null = null;
  descargandoSeguridad: string | null = null;
  importando: boolean = false;
  respaldoInfo: RespaldoInfo | null = null;
  archivoRespaldoSeleccionado: File | null = null;

  // Estado de pestaña "Acerca de" y Cambio de Licencia
  cargandoAcercaDe: boolean = false;
  acercaDeBackend: AcercaDeBackendInfo | null = null;
  acercaDeDesktop: AcercaDeDesktopInfo | null = null;
  mostrarFormCambioLicencia: boolean = false;
  nuevaClaveLicencia: string = '';
  aplicandoLicencia: boolean = false;
  copiadoMachineId: boolean = false;

  // Impresora y Cajón físico (configuración local de este equipo en Electron)
  esElectron: boolean = false;
  impresorasLocales: LocalPrinterDevice[] = [];
  cargandoImpresoras: boolean = false;
  probandoCajon: boolean = false;
  configImpresoraLocal: LocalPrinterConfig = {
    deviceName: '',
    abrirCajonAuto: false,
    cajonPin: 2,
    margenIzquierdoPx: null
  };

  // Pantalla local donde se abre Punto de Venta (para Admin/Supervisor)
  pantallasPos: PantallaConectada[] = [];
  pantallaPosSeleccionadaId: string = '';
  detectandoPantallasPos: boolean = false;
  soportaPantallasPos: boolean = false;
  minutosBloqueoInactividad: number = 0;

  logoTipo: 'ninguno' | 'servidor' | 'url' = 'ninguno';
  logoUrlInput: string = '';
  archivoLogoSeleccionado: File | null = null;
  logoPreview: string | null = null;
  logoPreviewError: boolean = false;
  logoActualServidor: string | null = null;

  constructor(
    private fb: FormBuilder,
    private configService: ConfiguracionSistemaService,
    private respaldosService: RespaldosService,
    private printService: PrintService,
    private facturacionService: FacturacionService,
    private asistenciaService: AsistenciaService,
    private bloqueoService: BloqueoPantallaService,
    private router: Router,
    private route: ActivatedRoute,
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

    this.formFacturacion = this.fb.group({
      facturacion_activa: [false],
      facturacion_proveedor: ['facturama_web'],
      facturacion_ambiente: ['sandbox', [Validators.required]],
      facturacion_usuario: ['', [Validators.maxLength(191)]],
      facturacion_password: ['', [Validators.maxLength(255)]],
      facturacion_cp_expedicion: ['', [Validators.maxLength(10)]],
      facturacion_serie: ['', [Validators.maxLength(25)]],
      facturacion_razon_social: ['', [Validators.maxLength(255)]],
      facturacion_regimen_emisor: ['']
    });
  }

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.cargar();
      this.esElectron = this.printService.isElectronDesktop();
      this.configImpresoraLocal = this.printService.getLocalPrinterConfig();
      if (this.esElectron) {
        this.cargarImpresorasLocales();
      }
      this.soportaPantallasPos = this.asistenciaService.soportaDeteccionPantallas();
      this.minutosBloqueoInactividad = this.bloqueoService.getMinutosInactividad();
      const pantallaPosGuardada = this.asistenciaService.getPantallaPosGuardada();
      if (pantallaPosGuardada) {
        this.pantallaPosSeleccionadaId = pantallaPosGuardada.id;
        this.pantallasPos = [pantallaPosGuardada];
      }
      if (this.esElectron) {
        this.detectarPantallasPos(true);
      }
      this.route.queryParamMap.subscribe((params) => {
        const tab = params.get('tab');
        if (tab === 'acerca' || tab === 'respaldos' || tab === 'general' || tab === 'facturacion') {
          this.cambiarTab(tab);
        }
      });
    }
  }

  async detectarPantallasPos(silencioso: boolean = false): Promise<void> {
    if (this.detectandoPantallasPos) return;
    this.detectandoPantallasPos = true;
    const res = await this.asistenciaService.detectarPantallas();
    this.detectandoPantallasPos = false;

    if (res.ok) {
      this.pantallasPos = res.pantallas;
      const guardada = this.asistenciaService.getPantallaPosGuardada();
      if (guardada && !this.pantallasPos.some((p) => p.id === guardada.id)) {
        this.pantallaPosSeleccionadaId = '';
        this.asistenciaService.setPantallaPosGuardada(null);
      } else if (guardada) {
        const match = this.pantallasPos.find((p) => p.id === guardada.id);
        if (match) {
          this.asistenciaService.setPantallaPosGuardada(match);
        }
      }

      if (!silencioso) {
        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: `${res.pantallas.length} pantalla(s) detectada(s)`,
          showConfirmButton: false,
          timer: 1800
        });
      }
    } else if (!silencioso) {
      Swal.fire('Detección de pantallas', res.message || 'No se pudieron detectar pantallas adicionales.', 'info');
    }
  }

  onCambioPantallaPos(): void {
    if (!this.pantallaPosSeleccionadaId) {
      this.asistenciaService.setPantallaPosGuardada(null);
      return;
    }
    const sel = this.pantallasPos.find((p) => p.id === this.pantallaPosSeleccionadaId) || null;
    this.asistenciaService.setPantallaPosGuardada(sel);
  }

  onCambioBloqueoInactividad(): void {
    this.bloqueoService.setMinutosInactividad(this.minutosBloqueoInactividad);
  }

  cargarImpresorasLocales(): void {
    if (!this.esElectron) return;
    this.cargandoImpresoras = true;
    this.printService.listarImpresorasLocales().then((list) => {
      this.impresorasLocales = list;
      this.cargandoImpresoras = false;
    }).catch(() => {
      this.cargandoImpresoras = false;
    });
  }

  guardarConfigImpresoraLocal(): void {
    this.configImpresoraLocal = this.printService.saveLocalPrinterConfig(this.configImpresoraLocal);
  }

  probarTicketLocal(): void {
    this.guardarConfigImpresoraLocal();
    this.printService.imprimirTicketPrueba();
  }

  probarCajonLocal(): void {
    this.guardarConfigImpresoraLocal();
    if (this.probandoCajon) return;
    this.probandoCajon = true;
    this.printService.abrirCajonFisico(true).then((res) => {
      this.probandoCajon = false;
      if (res.ok) {
        Swal.fire({
          icon: 'success',
          title: 'Pulso enviado al cajón',
          text: `Se envió la señal de apertura a "${res.printer || 'impresora predeterminada'}".`,
          timer: 1800,
          showConfirmButton: false
        });
      } else {
        Swal.fire('No se pudo abrir el cajón', res.message || 'Verifica que la impresora térmica esté encendida y conectada.', 'warning');
      }
    });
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

  // ---------------------------------------------------------------------------
  // Pestaña de Respaldos (Exportación e Importación de Base de Datos)
  // ---------------------------------------------------------------------------

  cambiarTab(tab: 'general' | 'facturacion' | 'respaldos' | 'acerca'): void {
    this.tabActiva = tab;
    if (tab === 'facturacion' && !this.cargandoFacturacion) {
      this.cargarConfigFacturacion();
    } else if (tab === 'respaldos' && !this.respaldoInfo && !this.cargandoRespaldos) {
      this.cargarInfoRespaldos();
    } else if (tab === 'acerca' && !this.acercaDeBackend && !this.cargandoAcercaDe) {
      this.cargarAcercaDe();
    }
  }

  cargarConfigFacturacion(): void {
    this.cargandoFacturacion = true;
    this.resultadoPruebaFact = null;
    this.facturacionService.getConfig().subscribe({
      next: (res: any) => {
        this.cargandoFacturacion = false;
        if (res && res.success && res.data) {
          const d = res.data;
          this.tienePasswordFacturacion = !!d.tiene_password;
          this.facturacionHabilitadaActual = !!d.facturacion_habilitada;
          this.formFacturacion.patchValue({
            facturacion_activa: !!d.facturacion_activa,
            facturacion_proveedor: d.facturacion_proveedor || 'facturama_web',
            facturacion_ambiente: d.facturacion_ambiente || 'sandbox',
            facturacion_usuario: d.facturacion_usuario || '',
            facturacion_password: '',
            facturacion_cp_expedicion: d.facturacion_cp_expedicion || '',
            facturacion_serie: d.facturacion_serie || '',
            facturacion_razon_social: d.facturacion_razon_social || '',
            facturacion_regimen_emisor: d.facturacion_regimen_emisor || ''
          });
        }
      },
      error: (err) => {
        this.cargandoFacturacion = false;
        console.error('Error al cargar configuración de facturación:', err);
      }
    });
  }

  probarConexionFacturacion(): void {
    const val = this.formFacturacion.value;
    if (!val.facturacion_usuario?.trim() || (!val.facturacion_password?.trim() && !this.tienePasswordFacturacion)) {
      Swal.fire('Datos incompletos', 'Captura tu usuario y contraseña de Facturama para probar la conexión.', 'warning');
      return;
    }
    this.probandoFacturacion = true;
    this.resultadoPruebaFact = null;
    this.facturacionService.probarConexion(val).subscribe({
      next: (res: any) => {
        this.probandoFacturacion = false;
        this.resultadoPruebaFact = {
          ok: !!res?.success,
          message: res?.message || 'Conexión exitosa con Facturama.'
        };
      },
      error: (err: any) => {
        this.probandoFacturacion = false;
        this.resultadoPruebaFact = {
          ok: false,
          message: err?.error?.message || 'No se pudo conectar con Facturama. Verifica credenciales y ambiente.'
        };
      }
    });
  }

  guardarConfigFacturacion(): void {
    const val = this.formFacturacion.value;
    if (val.facturacion_activa) {
      if (!val.facturacion_usuario?.trim() || (!val.facturacion_password?.trim() && !this.tienePasswordFacturacion)) {
        Swal.fire('Credenciales requeridas', 'Para habilitar el módulo de Facturación captura el Usuario y Contraseña de Facturama.', 'warning');
        return;
      }
      if (!/^\d{5}$/.test((val.facturacion_cp_expedicion || '').trim())) {
        Swal.fire('Código Postal requerido', 'Captura el Código Postal de expedición (5 dígitos) registrado en tu cuenta de Facturama.', 'warning');
        return;
      }
    }

    this.guardandoFacturacion = true;
    this.facturacionService.saveConfig(val).subscribe({
      next: (res: any) => {
        this.guardandoFacturacion = false;
        if (res && res.success) {
          this.tienePasswordFacturacion = !!res.data?.tiene_password;
          this.facturacionHabilitadaActual = !!res.data?.facturacion_habilitada;
          this.formFacturacion.patchValue({ facturacion_password: '' });
          Swal.fire({
            icon: 'success',
            title: this.facturacionHabilitadaActual ? 'Facturación Habilitada' : 'Configuración Guardada',
            text: this.facturacionHabilitadaActual
              ? 'El menú de Facturación y los accesos en Ventas y POS ya están activos.'
              : 'La configuración se guardó y el menú de Facturación permanece oculto.',
            confirmButtonColor: '#0b1e3d'
          });
        } else {
          Swal.fire('Error', res?.message || 'No se pudo guardar la configuración.', 'error');
        }
      },
      error: (err: any) => {
        this.guardandoFacturacion = false;
        Swal.fire('Error', err?.error?.message || 'Error al guardar la configuración de facturación.', 'error');
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Pestaña "Acerca de" (Información del sistema, peso total y cambio de licencia)
  // ---------------------------------------------------------------------------

  cargarAcercaDe(): void {
    this.cargandoAcercaDe = true;

    const win = isPlatformBrowser(this.platformId) ? (window as any) : null;
    if (this.esElectron && win?.electronAPI?.getAboutInfo) {
      win.electronAPI.getAboutInfo().then((deskInfo: AcercaDeDesktopInfo) => {
        this.acercaDeDesktop = deskInfo;
      }).catch((err: any) => {
        console.error('Error al consultar getAboutInfo de Electron:', err);
      });
    }

    this.respaldosService.obtenerAcercaDe().subscribe({
      next: (res) => {
        this.cargandoAcercaDe = false;
        if (res && res.success) {
          this.acercaDeBackend = res.data;
        }
      },
      error: (err) => {
        this.cargandoAcercaDe = false;
        console.error('Error al consultar Acerca de:', err);
        Swal.fire('Error', err?.error?.message || 'No se pudo cargar la información del sistema.', 'error');
      }
    });
  }

  get modoOperacionLabel(): string {
    if (!this.esElectron) return 'Navegador Web / Red Local';
    switch (this.acercaDeDesktop?.mode) {
      case 'servidor': return 'Escritorio · Modo Servidor Local';
      case 'cliente': return 'Escritorio · Modo Cliente LAN';
      case 'cliente_web': return 'Escritorio · Modo Cliente Web (Nube)';
      default: return 'Aplicación de Escritorio';
    }
  }

  get pesoTotalTexto(): string {
    if (this.acercaDeDesktop?.storage?.totalBytes) {
      return this.formatearMb(this.acercaDeDesktop.storage.totalMb);
    }
    if (this.acercaDeBackend?.almacenamiento) {
      return this.formatearMb(this.acercaDeBackend.almacenamiento.total_datos_mb);
    }
    return '0 MB';
  }

  formatearMb(mb: number | undefined | null): string {
    const val = Number(mb || 0);
    if (val >= 1024) {
      return `${(val / 1024).toFixed(2)} GB`;
    }
    return `${val.toFixed(2)} MB`;
  }

  copiarMachineId(): void {
    const code = this.acercaDeDesktop?.licencia?.machineId;
    if (!code || !isPlatformBrowser(this.platformId)) return;
    navigator.clipboard?.writeText(code).then(() => {
      this.copiadoMachineId = true;
      setTimeout(() => { this.copiadoMachineId = false; }, 1800);
    }).catch(() => {});
  }

  abrirAsistenteConfiguracionElectron(): void {
    const win = isPlatformBrowser(this.platformId) ? (window as any) : null;
    if (win?.electronAPI?.openSetupWizard) {
      win.electronAPI.openSetupWizard();
    }
  }

  aplicarNuevaLicencia(): void {
    const clave = (this.nuevaClaveLicencia || '').trim();
    if (!clave) {
      Swal.fire('Clave requerida', 'Pega la nueva clave de activación (POSC1....) antes de aplicar.', 'warning');
      return;
    }

    const win = isPlatformBrowser(this.platformId) ? (window as any) : null;
    if (!win?.electronAPI?.license?.activate) {
      Swal.fire('No disponible', 'El cambio de licencia solo está disponible desde la aplicación de escritorio.', 'info');
      return;
    }

    this.aplicandoLicencia = true;
    win.electronAPI.license.activate(clave).then((res: any) => {
      this.aplicandoLicencia = false;
      if (res && res.valid) {
        this.nuevaClaveLicencia = '';
        this.mostrarFormCambioLicencia = false;
        this.cargarAcercaDe();

        const expText = res.payload?.exp
          ? `Vigente hasta ${res.payload.exp}`
          : 'Licencia Permanente (Pago único)';

        Swal.fire({
          icon: 'success',
          title: 'Licencia actualizada',
          html: `
            <div class="small">
              Se activó correctamente la nueva licencia para <strong>${this.escaparHtml(res.payload?.cli || 'este equipo')}</strong>.<br>
              <span class="text-success fw-semibold">${this.escaparHtml(expText)}</span>
            </div>
          `,
          confirmButtonColor: '#0b1e3d'
        });
      } else {
        Swal.fire(
          'Clave inválida',
          res?.reason || 'La clave ingresada no es válida para este Código de Equipo. Tu licencia anterior permanece intacta.',
          'error'
        );
      }
    }).catch((err: any) => {
      this.aplicandoLicencia = false;
      Swal.fire('Error', err?.message || 'Ocurrió un error al validar la nueva clave.', 'error');
    });
  }

  cargarInfoRespaldos(): void {
    this.cargandoRespaldos = true;
    this.respaldosService.obtenerInfo().subscribe({
      next: (res) => {
        this.cargandoRespaldos = false;
        if (res && res.success) {
          this.respaldoInfo = res.data;
        }
      },
      error: (err) => {
        this.cargandoRespaldos = false;
        console.error('Error al cargar información de respaldos:', err);
        Swal.fire('Error', err.error?.message || 'No se pudo consultar la información de la base de datos.', 'error');
      }
    });
  }

  exportarRespaldo(formato: 'zip' | 'sql'): void {
    if (this.exportandoFormato || this.importando) return;
    this.exportandoFormato = formato;

    this.respaldosService.exportar(formato).subscribe({
      next: (res) => {
        this.exportandoFormato = null;
        const blob = res.body;
        if (!blob) {
          Swal.fire('Error', 'El servidor no devolvió datos para el respaldo.', 'error');
          return;
        }
        const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
        const fallback = formato === 'zip'
          ? `POSComandex_Completo_${stamp}.zip`
          : `POSComandex_BD_${stamp}.sql`;
        const filename = this.respaldosService.extraerNombreArchivo(res, fallback);
        this.respaldosService.dispararDescargaBlob(blob, filename);

        Swal.fire({
          icon: 'success',
          title: 'Respaldo descargado',
          text: `Se generó y descargó "${filename}". Guárdalo en un lugar seguro (USB o nube).`,
          confirmButtonColor: '#0b1e3d'
        });

        this.cargarInfoRespaldos();
      },
      error: (err) => {
        this.exportandoFormato = null;
        this.leerErrorBlob(err, 'No se pudo generar el respaldo.').then((msg) => {
          Swal.fire('Error al exportar', msg, 'error');
        });
      }
    });
  }

  descargarRespaldoSeguridad(nombre: string): void {
    if (this.descargandoSeguridad) return;
    this.descargandoSeguridad = nombre;

    this.respaldosService.descargarSeguridad(nombre).subscribe({
      next: (res) => {
        this.descargandoSeguridad = null;
        if (res.body) {
          this.respaldosService.dispararDescargaBlob(res.body, nombre);
        }
      },
      error: (err) => {
        this.descargandoSeguridad = null;
        this.leerErrorBlob(err, 'No se pudo descargar el respaldo de seguridad.').then((msg) => {
          Swal.fire('Error', msg, 'error');
        });
      }
    });
  }

  onArchivoRespaldoSeleccionado(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) {
      this.archivoRespaldoSeleccionado = null;
      return;
    }

    const file = input.files[0];
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext !== 'zip' && ext !== 'sql') {
      Swal.fire('Formato no válido', 'Solo se aceptan respaldos con extensión .zip o .sql.', 'warning');
      input.value = '';
      this.archivoRespaldoSeleccionado = null;
      return;
    }

    const maxMb = this.respaldoInfo?.max_upload_mb || 256;
    if (file.size > maxMb * 1024 * 1024) {
      Swal.fire(
        'Archivo demasiado grande',
        `El archivo pesa ${(file.size / 1048576).toFixed(2)} MB y supera el límite actual del servidor (${maxMb} MB).`,
        'warning'
      );
      input.value = '';
      this.archivoRespaldoSeleccionado = null;
      return;
    }

    this.archivoRespaldoSeleccionado = file;
  }

  limpiarArchivoRespaldo(inputEl?: HTMLInputElement): void {
    this.archivoRespaldoSeleccionado = null;
    if (inputEl) {
      inputEl.value = '';
    }
  }

  get archivoRespaldoEsZip(): boolean {
    return !!this.archivoRespaldoSeleccionado?.name.toLowerCase().endsWith('.zip');
  }

  get archivoRespaldoTamanoTexto(): string {
    if (!this.archivoRespaldoSeleccionado) return '';
    const bytes = this.archivoRespaldoSeleccionado.size;
    if (bytes >= 1048576) {
      return `${(bytes / 1048576).toFixed(2)} MB`;
    }
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  confirmarImportacion(inputEl?: HTMLInputElement): void {
    if (!this.archivoRespaldoSeleccionado || this.importando) return;
    const archivo = this.archivoRespaldoSeleccionado;

    Swal.fire({
      icon: 'warning',
      title: '¿Restaurar base de datos?',
      html: `
        <div class="text-start small">
          <p class="mb-2">Estás a punto de restaurar el archivo <strong>${this.escaparHtml(archivo.name)}</strong> (${this.archivoRespaldoTamanoTexto}).</p>
          <ul class="mb-3 ps-3 text-muted">
            <li>Se <strong>reemplazarán todos los datos actuales</strong> de la base de datos.</li>
            <li>Antes de sobrescribir, el sistema guardará un <strong>respaldo automático de seguridad</strong>.</li>
            <li>Si ocurre cualquier error, el sistema revertirá automáticamente al estado anterior.</li>
          </ul>
          <label class="form-label fw-bold text-dark mb-1">Confirma tu contraseña actual para continuar:</label>
        </div>
      `,
      input: 'password',
      inputPlaceholder: 'Tu contraseña de acceso',
      inputAttributes: {
        autocapitalize: 'off',
        autocorrect: 'off',
        autocomplete: 'current-password'
      },
      showCancelButton: true,
      confirmButtonText: 'Sí, restaurar ahora',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      preConfirm: (password) => {
        if (!password || !String(password).trim()) {
          Swal.showValidationMessage('Debes ingresar tu contraseña para autorizar la restauración.');
          return false;
        }
        return String(password);
      }
    }).then((result) => {
      if (!result.isConfirmed || !result.value) return;
      this.ejecutarImportacion(archivo, result.value, inputEl);
    });
  }

  private ejecutarImportacion(archivo: File, password: string, inputEl?: HTMLInputElement): void {
    this.importando = true;
    Swal.fire({
      title: 'Restaurando base de datos...',
      html: 'Creando respaldo preventivo y aplicando datos.<br><small class="text-muted">Por favor no cierres ni recargues esta ventana.</small>',
      allowOutsideClick: false,
      allowEscapeKey: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });

    this.respaldosService.importar(archivo, password).subscribe({
      next: (res) => {
        this.importando = false;
        this.limpiarArchivoRespaldo(inputEl);

        if (res && res.success) {
          const d = res.data || {};
          const imgTxt = d.imagenes_restauradas > 0
            ? `<br>• Imágenes restauradas: <strong>${d.imagenes_restauradas}</strong>`
            : '';

          Swal.fire({
            icon: 'success',
            title: 'Restauración completada',
            html: `
              <div class="text-start small">
                La base de datos fue restaurada correctamente desde <strong>${this.escaparHtml(d.archivo || archivo.name)}</strong>.<br><br>
                • Sentencias SQL ejecutadas: <strong>${d.sentencias_ejecutadas ?? 0}</strong>${imgTxt}<br>
                • Respaldo preventivo guardado: <code>${this.escaparHtml(d.respaldo_seguridad || '')}</code><br><br>
                Se cerrará la sesión para recargar los datos y configuración actualizados.
              </div>
            `,
            confirmButtonText: 'Volver al inicio de sesión',
            confirmButtonColor: '#0b1e3d',
            allowOutsideClick: false
          }).then(() => {
            if (isPlatformBrowser(this.platformId)) {
              localStorage.removeItem('userToken');
              localStorage.removeItem('idUsuario');
              localStorage.removeItem('idTipo');
              localStorage.removeItem('userPermisos');
              localStorage.removeItem('idSucursal');
              localStorage.removeItem('sucursal');
              localStorage.removeItem('idCaja');
              localStorage.removeItem('caja');
              localStorage.removeItem('app_config_sistema');
            }
            this.router.navigate(['/login']).then(() => {
              if (isPlatformBrowser(this.platformId)) {
                window.location.reload();
              }
            });
          });
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo completar la restauración.', 'warning');
          this.cargarInfoRespaldos();
        }
      },
      error: (err) => {
        this.importando = false;
        const msg = err?.error?.message || 'Ocurrió un error durante la restauración del respaldo.';
        Swal.fire('No se pudo restaurar', msg, 'error');
        this.cargarInfoRespaldos();
      }
    });
  }

  private leerErrorBlob(err: any, fallback: string): Promise<string> {
    if (err?.error instanceof Blob) {
      return err.error.text().then((txt: string) => {
        try {
          const parsed = JSON.parse(txt);
          return parsed?.message || fallback;
        } catch {
          return fallback;
        }
      }).catch(() => fallback);
    }
    return Promise.resolve(err?.error?.message || fallback);
  }

  private escaparHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
