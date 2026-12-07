import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import Swal from 'sweetalert2';
import { ReportesService } from '../../../../services/reportes.service';

@Component({
  selector: 'app-reporte-comandas',
  templateUrl: './reporte-comandas.component.html',
  styleUrls: []
})
export class ReporteComandasComponent implements OnChanges {
  @Input() fechaInicio!: string;
  @Input() fechaFin!: string;
  @Input() idSucursal!: number;
  @Input() idMesero: number = 0;
  @Input() idCocinero: number = 0;
  @Input() estatusComanda: string = 'todos';

  @Output() usuariosCargados = new EventEmitter<any[]>();
  @Output() verDetalleFolio = new EventEmitter<string>();

  loading = false;
  kpis: any = null;
  porMesero: any[] = [];
  porCocinero: any[] = [];
  comandas: any[] = [];

  constructor(private reportesService: ReportesService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (
      changes['fechaInicio'] ||
      changes['fechaFin'] ||
      changes['idSucursal'] ||
      changes['idMesero'] ||
      changes['idCocinero'] ||
      changes['estatusComanda']
    ) {
      this.cargarReporte();
    }
  }

  cargarReporte(): void {
    if (!this.fechaInicio || !this.fechaFin) return;

    this.loading = true;
    const sucFilter = this.idSucursal && this.idSucursal !== 0 ? this.idSucursal : undefined;
    const meseroFilter = this.idMesero && this.idMesero !== 0 ? this.idMesero : undefined;
    const cocineroFilter = this.idCocinero && this.idCocinero !== 0 ? this.idCocinero : undefined;

    this.reportesService
      .obtenerReporteComandas(
        this.fechaInicio,
        this.fechaFin,
        sucFilter,
        meseroFilter,
        cocineroFilter,
        this.estatusComanda
      )
      .subscribe({
        next: (res: any) => {
          this.loading = false;
          if (res && res.success && res.data) {
            this.kpis = res.data.kpis || null;
            this.porMesero = res.data.por_mesero || [];
            this.porCocinero = res.data.por_cocinero || [];
            this.comandas = res.data.comandas || [];
            if (Array.isArray(res.data.usuarios_filtro)) {
              this.usuariosCargados.emit(res.data.usuarios_filtro);
            }
          } else {
            this.kpis = null;
            this.porMesero = [];
            this.porCocinero = [];
            this.comandas = [];
          }
        },
        error: (err) => {
          this.loading = false;
          console.error('Error al cargar reporte de comandas:', err);
          Swal.fire('Error', err.error?.message || 'No se pudo cargar el reporte de comandas.', 'error');
        }
      });
  }

  abrirEnDetalle(folio: string): void {
    if (folio) {
      this.verDetalleFolio.emit(folio);
    }
  }

  getEstatusLabel(estatus: string): string {
    switch (estatus) {
      case 'pendiente': return 'Pendiente';
      case 'en_preparacion': return 'En preparación';
      case 'listo': return 'Lista';
      case 'entregado': return 'Entregada';
      case 'cancelada': return 'Cancelada';
      default: return estatus;
    }
  }

  getEstatusClass(estatus: string): string {
    switch (estatus) {
      case 'pendiente': return 'bg-warning-subtle text-warning-emphasis';
      case 'en_preparacion': return 'bg-primary-subtle text-primary';
      case 'listo': return 'bg-success-subtle text-success';
      case 'entregado': return 'bg-secondary-subtle text-secondary';
      case 'cancelada': return 'bg-danger-subtle text-danger';
      default: return 'bg-light text-dark';
    }
  }
}
