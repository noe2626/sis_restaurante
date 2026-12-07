import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import Swal from 'sweetalert2';
import { ReportesService } from '../../../../services/reportes.service';

@Component({
  selector: 'app-reporte-comandas-detalle',
  templateUrl: './reporte-comandas-detalle.component.html',
  styleUrls: []
})
export class ReporteComandasDetalleComponent implements OnChanges {
  @Input() fechaInicio!: string;
  @Input() fechaFin!: string;
  @Input() idSucursal!: number;
  @Input() folioBusqueda: string = '';
  @Input() idMesero: number = 0;
  @Input() idCocinero: number = 0;
  @Input() estatusComanda: string = 'todos';

  @Output() usuariosCargados = new EventEmitter<any[]>();

  loading = false;
  resumen: any = null;
  rondas: any[] = [];

  constructor(private reportesService: ReportesService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (
      changes['fechaInicio'] ||
      changes['fechaFin'] ||
      changes['idSucursal'] ||
      changes['folioBusqueda'] ||
      changes['idMesero'] ||
      changes['idCocinero'] ||
      changes['estatusComanda']
    ) {
      this.cargarDetalle();
    }
  }

  cargarDetalle(): void {
    if ((!this.fechaInicio || !this.fechaFin) && !this.folioBusqueda?.trim()) {
      return;
    }

    this.loading = true;
    const sucFilter = this.idSucursal && this.idSucursal !== 0 ? this.idSucursal : undefined;
    const meseroFilter = this.idMesero && this.idMesero !== 0 ? this.idMesero : undefined;
    const cocineroFilter = this.idCocinero && this.idCocinero !== 0 ? this.idCocinero : undefined;

    this.reportesService
      .obtenerReporteComandasDetalle(
        this.fechaInicio,
        this.fechaFin,
        sucFilter,
        this.folioBusqueda,
        meseroFilter,
        cocineroFilter,
        this.estatusComanda
      )
      .subscribe({
        next: (res: any) => {
          this.loading = false;
          if (res && res.success && res.data) {
            this.resumen = res.data.resumen || null;
            this.rondas = res.data.rondas || [];
            if (Array.isArray(res.data.usuarios_filtro)) {
              this.usuariosCargados.emit(res.data.usuarios_filtro);
            }
          } else {
            this.resumen = null;
            this.rondas = [];
          }
        },
        error: (err) => {
          this.loading = false;
          console.error('Error al cargar detalle de rondas:', err);
          Swal.fire('Error', err.error?.message || 'No se pudo cargar el detalle de rondas.', 'error');
        }
      });
  }

  formatCantidad(cantidad: number): string {
    return parseFloat(Number(cantidad).toFixed(2)).toString();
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
      case 'pendiente': return 'bg-warning text-dark';
      case 'en_preparacion': return 'bg-primary text-white';
      case 'listo': return 'bg-success text-white';
      case 'entregado': return 'bg-secondary-subtle text-secondary';
      case 'cancelada': return 'bg-danger-subtle text-danger';
      default: return 'bg-light text-dark';
    }
  }
}
