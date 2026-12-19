import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import CryptoJS from 'crypto-js';
import { environment } from '../../../environments/environment';
import {
  CATALOGOS_SAT_DEFAULT,
  CatalogosSat,
  FacturacionService
} from '../../services/facturacion.service';
import { SucursalesService } from '../../services/sucursales.service';
import { ConfiguracionSistemaService } from '../../services/configuracion-sistema.service';

declare var bootstrap: any;

@Component({
  selector: 'app-facturacion',
  templateUrl: './facturacion.component.html',
  styleUrl: './facturacion.component.css'
})
export class FacturacionComponent implements OnInit, OnDestroy {
  catalogos: CatalogosSat = CATALOGOS_SAT_DEFAULT;
  facturas: any[] = [];
  sucursales: any[] = [];
  cargando: boolean = false;
  ambiente: 'sandbox' | 'produccion' = 'sandbox';
  roleId: number = 0;

  resumen = {
    total_timbradas: 0,
    total_canceladas: 0,
    monto_timbrado: 0
  };

  filtros = {
    idSucursal: 0,
    fecha_inicio: '',
    fecha_fin: '',
    tipo: 'todos',
    estatus: 'todos',
    busqueda: ''
  };

  // Modal Factura Global
  globalForm = {
    idSucursal: 0,
    fecha_inicio: '',
    fecha_fin: '',
    periodicidad: '01',
    meses: '01',
    anio: new Date().getFullYear(),
    forma_pago: '01'
  };
  ventasPendientesGlobal: any[] = [];
  seleccionadasGlobal: Set<number> = new Set<number>();
  buscandoPendientes: boolean = false;
  busquedaGlobalEjecutada: boolean = false;
  timbrandoGlobal: boolean = false;

  // Modal Cancelar CFDI
  facturaACancelar: any = null;
  motivoCancelacion: string = '02';
  uuidSustitucion: string = '';
  cancelando: boolean = false;

  // Estado descarga individual
  descargandoId: string | null = null;

  private configSub?: Subscription;

  constructor(
    private facturacionService: FacturacionService,
    private sucursalesService: SucursalesService,
    private configService: ConfiguracionSistemaService
  ) {}

  ngOnInit(): void {
    this.roleId = this.obtenerRoleId();
    const hoy = new Date();
    const primerDiaMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);

    this.filtros.fecha_inicio = this.formatDateInput(primerDiaMes);
    this.filtros.fecha_fin = this.formatDateInput(hoy);

    this.globalForm.fecha_inicio = this.formatDateInput(hoy);
    this.globalForm.fecha_fin = this.formatDateInput(hoy);
    this.globalForm.meses = String(hoy.getMonth() + 1).padStart(2, '0');
    this.globalForm.anio = hoy.getFullYear();

    const sucursalActual = parseInt(localStorage.getItem('idSucursal') || '0', 10) || 0;
    this.globalForm.idSucursal = sucursalActual;

    this.configSub = this.configService.config$.subscribe(cfg => {
      this.ambiente = cfg.facturacion_ambiente === 'produccion' ? 'produccion' : 'sandbox';
    });

    this.cargarCatalogos();
    this.cargarSucursales();
    this.listarFacturas();
  }

  ngOnDestroy(): void {
    this.configSub?.unsubscribe();
  }

  private obtenerRoleId(): number {
    try {
      const enc = localStorage.getItem('idTipo') || '';
      if (!enc) return 0;
      return parseInt(CryptoJS.AES.decrypt(enc, environment.secretKey).toString(CryptoJS.enc.Utf8), 10) || 0;
    } catch {
      return 0;
    }
  }

  private formatDateInput(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  cargarCatalogos(): void {
    this.facturacionService.getCatalogos().subscribe({
      next: (res: any) => {
        if (res && res.success && res.data) {
          this.catalogos = { ...CATALOGOS_SAT_DEFAULT, ...res.data };
        }
      },
      error: () => {}
    });
  }

  cargarSucursales(): void {
    const obs = this.roleId === 1
      ? this.sucursalesService.getAllSucursales()
      : this.sucursalesService.getSucursalesByUsuario();

    obs.subscribe({
      next: (res: any) => {
        const rawLista = Array.isArray(res) ? res : (res?.data || res?.sucursales || []);
        this.sucursales = rawLista
          .filter((s: any) => s.estatus === undefined || s.estatus === null || s.estatus === 1 || s.estatus === true)
          .map((s: any) => ({
            id: Number(s.idSucursal ?? s.id ?? 0),
            nombre: s.sucursal || s.nombre || 'Sucursal',
            maneja_iva: Boolean(s.maneja_iva ?? s.manejaIva),
            calcula_iva_pos: Boolean(s.calcula_iva_pos ?? s.calculaIvaPos)
          }))
          .filter((s: any) => s.id > 0);
        const existeSucursalGlobal = this.sucursales.some((s: any) => Number(s.id) === Number(this.globalForm.idSucursal));
        if ((!this.globalForm.idSucursal || !existeSucursalGlobal) && this.sucursales.length > 0) {
          this.globalForm.idSucursal = Number(this.sucursales[0].id);
        }
      },
      error: () => {
        this.sucursales = [];
      }
    });
  }

  listarFacturas(): void {
    if (this.filtros.fecha_inicio && this.filtros.fecha_fin && this.filtros.fecha_inicio > this.filtros.fecha_fin) {
      Swal.fire('Rango inválido', 'La fecha inicio no puede ser mayor que la fecha fin.', 'warning');
      return;
    }
    this.cargando = true;
    const params: any = {
      fecha_inicio: this.filtros.fecha_inicio,
      fecha_fin: this.filtros.fecha_fin,
      tipo: this.filtros.tipo,
      estatus: this.filtros.estatus,
      busqueda: this.filtros.busqueda
    };
    if (this.filtros.idSucursal > 0) {
      params.idSucursal = this.filtros.idSucursal;
    }

    this.facturacionService.listarFacturas(params).subscribe({
      next: (res: any) => {
        this.cargando = false;
        if (res && res.success) {
          this.facturas = res.data || [];
          if (res.resumen) {
            this.resumen = res.resumen;
          }
          if (res.ambiente) {
            this.ambiente = res.ambiente === 'produccion' ? 'produccion' : 'sandbox';
          }
        }
      },
      error: (err) => {
        this.cargando = false;
        Swal.fire('Error', err?.error?.message || 'No se pudieron cargar las facturas.', 'error');
      }
    });
  }

  limpiarFiltros(): void {
    const hoy = new Date();
    const primerDiaMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    this.filtros = {
      idSucursal: 0,
      fecha_inicio: this.formatDateInput(primerDiaMes),
      fecha_fin: this.formatDateInput(hoy),
      tipo: 'todos',
      estatus: 'todos',
      busqueda: ''
    };
    this.listarFacturas();
  }

  copiarUuid(uuid: string): void {
    if (!uuid) return;
    const notificar = () => {
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'UUID copiado al portapapeles',
        showConfirmButton: false,
        timer: 1500
      });
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(uuid).then(notificar).catch(() => this.copiarTextoFallback(uuid, notificar));
    } else {
      this.copiarTextoFallback(uuid, notificar);
    }
  }

  private copiarTextoFallback(texto: string, onSuccess: () => void): void {
    try {
      const ta = document.createElement('textarea');
      ta.value = texto;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      onSuccess();
    } catch {
      Swal.fire('UUID', texto, 'info');
    }
  }

  descargar(factura: any, formato: 'pdf' | 'xml'): void {
    if (!factura?.id) return;
    const key = `${factura.id}-${formato}`;
    this.descargandoId = key;
    this.facturacionService.descargarArchivo(factura.id, formato).subscribe({
      next: (blob: Blob) => {
        this.descargandoId = null;
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `CFDI_${factura.uuid || ('F' + factura.id)}.${formato}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      },
      error: async (err) => {
        this.descargandoId = null;
        const msg = await this.facturacionService.leerErrorBlob(err, `No se pudo descargar el ${formato.toUpperCase()}.`);
        Swal.fire('Error', msg, 'error');
      }
    });
  }

  enviarPorCorreo(factura: any): void {
    if (!factura?.id) return;
    Swal.fire({
      title: 'Enviar CFDI por Correo',
      html: `<div class="small text-muted mb-2">Se enviará el PDF y XML desde Facturama para el comprobante <strong>${factura.serie || ''}${factura.folio || ('#' + factura.id)}</strong>.</div>`,
      input: 'email',
      inputLabel: 'Correo electrónico del destinatario',
      inputValue: factura.email_receptor || '',
      inputPlaceholder: 'cliente@correo.com',
      showCancelButton: true,
      confirmButtonText: '<i class="bi bi-send-fill me-1"></i> Enviar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#0d6efd',
      inputValidator: (val) => {
        if (!val || !val.includes('@')) {
          return 'Ingresa un correo electrónico válido.';
        }
        return null;
      }
    }).then((result) => {
      if (result.isConfirmed && result.value) {
        Swal.fire({
          title: 'Enviando correo...',
          allowOutsideClick: false,
          didOpen: () => Swal.showLoading()
        });
        this.facturacionService.enviarCorreo(factura.id, result.value).subscribe({
          next: (res: any) => {
            if (res && res.success) {
              factura.email_receptor = result.value;
              factura.email_enviado = true;
              Swal.fire('Enviado', res.message || 'CFDI enviado correctamente.', 'success');
            } else {
              Swal.fire('Atención', res?.message || 'No se pudo enviar el correo.', 'warning');
            }
          },
          error: (err) => {
            Swal.fire('Error', err?.error?.message || 'No se pudo enviar el correo.', 'error');
          }
        });
      }
    });
  }

  abrirModalCancelar(factura: any): void {
    this.facturaACancelar = factura;
    this.motivoCancelacion = '02';
    this.uuidSustitucion = '';
    const el = document.getElementById('cancelarCfdiModal');
    if (el) {
      bootstrap.Modal.getOrCreateInstance(el).show();
    }
  }

  confirmarCancelacion(): void {
    if (!this.facturaACancelar) return;
    if (this.motivoCancelacion === '01') {
      const u = this.uuidSustitucion.trim();
      if (!u) {
        Swal.fire('Atención', 'El motivo 01 requiere capturar el UUID del comprobante sustituto.', 'warning');
        return;
      }
      if (!/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(u)) {
        Swal.fire('UUID inválido', 'El UUID sustituto debe tener formato estándar (ej. 12345678-1234-1234-1234-1234567890AB).', 'warning');
        return;
      }
    }

    this.cancelando = true;
    this.facturacionService
      .cancelarFactura(this.facturaACancelar.id, this.motivoCancelacion, this.uuidSustitucion.trim())
      .subscribe({
        next: (res: any) => {
          this.cancelando = false;
          if (res && res.success) {
            const el = document.getElementById('cancelarCfdiModal');
            if (el) bootstrap.Modal.getInstance(el)?.hide();
            Swal.fire('CFDI Cancelado', res.message || 'Comprobante cancelado correctamente.', 'success');
            this.listarFacturas();
          } else {
            Swal.fire('Atención', res?.message || 'No se pudo cancelar el comprobante.', 'warning');
          }
        },
        error: (err) => {
          this.cancelando = false;
          Swal.fire('Error', err?.error?.message || 'Error al cancelar el CFDI.', 'error');
        }
      });
  }

  // =========================================================
  // FACTURA GLOBAL
  // =========================================================

  abrirModalGlobal(): void {
    if (!this.globalForm.idSucursal && this.sucursales.length > 0) {
      this.globalForm.idSucursal = Number(this.sucursales[0].id);
    }
    this.ventasPendientesGlobal = [];
    this.seleccionadasGlobal.clear();
    this.busquedaGlobalEjecutada = false;

    const el = document.getElementById('facturaGlobalModal');
    if (el) {
      bootstrap.Modal.getOrCreateInstance(el).show();
    }
    if (this.globalForm.idSucursal) {
      this.buscarVentasPendientesGlobal();
    }
  }

  onFiltroGlobalChange(): void {
    this.ventasPendientesGlobal = [];
    this.seleccionadasGlobal.clear();
    this.busquedaGlobalEjecutada = false;
  }

  get sucursalGlobalEsSoloCfdi(): boolean {
    const s = this.sucursales.find((x: any) => Number(x.id) === Number(this.globalForm.idSucursal));
    return Boolean(s && s.maneja_iva && !s.calcula_iva_pos);
  }

  buscarVentasPendientesGlobal(): void {
    if (!this.globalForm.idSucursal || !this.globalForm.fecha_inicio || !this.globalForm.fecha_fin) {
      Swal.fire('Atención', 'Selecciona sucursal y rango de fechas.', 'warning');
      return;
    }
    if (this.globalForm.fecha_inicio > this.globalForm.fecha_fin) {
      Swal.fire('Rango inválido', 'La fecha inicio no puede ser mayor que la fecha fin.', 'warning');
      return;
    }

    // Ajustar mes y año de acuerdo a la fecha fin
    const partes = this.globalForm.fecha_fin.split('-');
    if (partes.length === 3) {
      this.globalForm.anio = parseInt(partes[0], 10) || new Date().getFullYear();
      this.globalForm.meses = partes[1];
    }

    this.buscandoPendientes = true;
    this.busquedaGlobalEjecutada = false;

    this.facturacionService
      .getVentasPendientesGlobal(this.globalForm.idSucursal, this.globalForm.fecha_inicio, this.globalForm.fecha_fin)
      .subscribe({
        next: (res: any) => {
          this.buscandoPendientes = false;
          this.busquedaGlobalEjecutada = true;
          if (res && res.success) {
            this.ventasPendientesGlobal = res.data || [];
            this.seleccionadasGlobal = new Set(this.ventasPendientesGlobal.map((v: any) => v.id));
            if (res.resumen?.forma_pago_sugerida) {
              this.globalForm.forma_pago = res.resumen.forma_pago_sugerida;
            }
          }
        },
        error: (err) => {
          this.buscandoPendientes = false;
          this.busquedaGlobalEjecutada = true;
          Swal.fire('Error', err?.error?.message || 'No se pudieron consultar las ventas pendientes.', 'error');
        }
      });
  }

  toggleVentaGlobal(id: number): void {
    if (this.seleccionadasGlobal.has(id)) {
      this.seleccionadasGlobal.delete(id);
    } else {
      this.seleccionadasGlobal.add(id);
    }
  }

  get todasSeleccionadasGlobal(): boolean {
    return (
      this.ventasPendientesGlobal.length > 0 &&
      this.seleccionadasGlobal.size === this.ventasPendientesGlobal.length
    );
  }

  toggleTodasGlobal(): void {
    if (this.todasSeleccionadasGlobal) {
      this.seleccionadasGlobal.clear();
    } else {
      this.seleccionadasGlobal = new Set(this.ventasPendientesGlobal.map((v: any) => v.id));
    }
  }

  get totalSeleccionadoGlobal(): number {
    return this.ventasPendientesGlobal
      .filter((v: any) => this.seleccionadasGlobal.has(v.id))
      .reduce((acc: number, v: any) => acc + (Number(v.total) || 0), 0);
  }

  timbrarGlobal(): void {
    if (this.seleccionadasGlobal.size === 0) {
      Swal.fire('Atención', 'Selecciona al menos una venta para timbrar la Factura Global.', 'warning');
      return;
    }

    const totalFmt = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(this.totalSeleccionadoGlobal);
    Swal.fire({
      title: '¿Timbrar Factura Global CFDI 4.0?',
      html: `Se emitirá un CFDI Global ante el SAT (${this.ambiente === 'produccion' ? '<strong>PRODUCCIÓN</strong>' : '<strong>Sandbox</strong>'}) agrupando <strong>${this.seleccionadasGlobal.size} ventas</strong> por un total de <strong>${totalFmt}</strong>.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, Timbrar Global',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#198754'
    }).then((confirm) => {
      if (!confirm.isConfirmed) return;

      this.timbrandoGlobal = true;
      const payload = {
        idSucursal: this.globalForm.idSucursal,
        fecha_inicio: this.globalForm.fecha_inicio,
        fecha_fin: this.globalForm.fecha_fin,
        periodicidad: this.globalForm.periodicidad,
        meses: this.globalForm.meses,
        anio: this.globalForm.anio,
        forma_pago: this.globalForm.forma_pago,
        venta_ids: Array.from(this.seleccionadasGlobal)
      };

      this.facturacionService.timbrarGlobal(payload).subscribe({
        next: (res: any) => {
          this.timbrandoGlobal = false;
          if (res && res.success) {
            const el = document.getElementById('facturaGlobalModal');
            if (el) bootstrap.Modal.getInstance(el)?.hide();
            this.listarFacturas();

            const factura = res.data;
            const totalTimbradoFmt = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(
              Number(factura?.total ?? this.totalSeleccionadoGlobal)
            );
            Swal.fire({
              icon: 'success',
              title: 'Factura Global Timbrada',
              html: `
                <div class="text-start small">
                  <p class="mb-1"><strong>UUID:</strong> <code>${factura?.uuid || 'Generado'}</code></p>
                  <p class="mb-1"><strong>Serie / Folio:</strong> ${(factura?.serie || '') + (factura?.folio || '')}</p>
                  <p class="mb-0"><strong>Total timbrado:</strong> ${totalTimbradoFmt}</p>
                </div>
              `,
              showDenyButton: true,
              showCancelButton: true,
              confirmButtonText: '<i class="bi bi-file-earmark-pdf me-1"></i> Descargar PDF',
              denyButtonText: '<i class="bi bi-filetype-xml me-1"></i> Descargar XML',
              cancelButtonText: 'Cerrar',
              confirmButtonColor: '#dc3545',
              denyButtonColor: '#0d6efd'
            }).then((act) => {
              if (act.isConfirmed && factura?.id) {
                this.descargar(factura, 'pdf');
              } else if (act.isDenied && factura?.id) {
                this.descargar(factura, 'xml');
              }
            });
          } else {
            Swal.fire('Atención', res?.message || 'No se pudo timbrar la Factura Global.', 'warning');
          }
        },
        error: (err) => {
          this.timbrandoGlobal = false;
          Swal.fire('Error al timbrar', err?.error?.message || 'Error de comunicación con Facturama.', 'error');
        }
      });
    });
  }
}
