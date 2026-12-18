import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import {
  MANUAL_SECTIONS,
  ManualSection,
  TOURS_GUIADOS,
  TourDefinition
} from '../data/manual-data';
import { PermisosService } from './permisos.service';
import { ConfiguracionSistemaService } from './configuracion-sistema.service';

export interface ActiveTourState {
  tour: TourDefinition;
  stepIndex: number;
}

const SECTION_EXTRA_PERMS: Record<string, string[]> = {
  inventarios: ['inventarios', 'mermas', 'fabricaciones'],
  compras: ['compras', 'gastos', 'proveedores'],
  'admin-operacion': ['promociones', 'precios-cliente', 'sesiones-caja', 'mesas', 'secciones-preparacion'],
  asistencia: ['asistencia'],
  configuracion: ['configuracion', 'sucursales', 'cajas', 'canales-venta']
};

@Injectable({
  providedIn: 'root'
})
export class ManualAyudaService {
  private drawerOpenSubject = new BehaviorSubject<boolean>(false);
  public drawerOpen$ = this.drawerOpenSubject.asObservable();

  private activeSectionIdSubject = new BehaviorSubject<string>('flujo-general');
  public activeSectionId$ = this.activeSectionIdSubject.asObservable();

  private activeTourSubject = new BehaviorSubject<ActiveTourState | null>(null);
  public activeTour$ = this.activeTourSubject.asObservable();

  constructor(
    private router: Router,
    private permisosService: PermisosService,
    private configService: ConfiguracionSistemaService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  getSeccionesPermitidas(): ManualSection[] {
    return MANUAL_SECTIONS.filter((sec) => this.puedeVerSeccion(sec));
  }

  puedeVerSeccion(sec: ManualSection): boolean {
    if (!sec.permisoKey) return true;
    if (sec.permisoKey === 'facturacion') {
      const factActiva = !!this.configService.getConfigSync().facturacion_habilitada;
      // Admin puede consultar la guía de configuración incluso antes de activar;
      // otros perfiles (Contador/Personalizado) solo la ven cuando Facturación está activa.
      if (!factActiva && !this.permisosService.canAccess('configuracion')) {
        return false;
      }
      return this.permisosService.canAccess('facturacion') || this.permisosService.canAccess('configuracion');
    }
    const extras = SECTION_EXTRA_PERMS[sec.id];
    if (extras && extras.length > 0) {
      return extras.some((k) => this.permisosService.canAccess(k));
    }
    return this.permisosService.canAccess(sec.permisoKey);
  }

  puedeEjecutarTour(tourId: string | undefined): boolean {
    if (!tourId) return false;
    const tour = TOURS_GUIADOS[tourId];
    if (!tour) return false;
    if (!tour.permisoKey) return true;
    if (tour.permisoKey === 'facturacion' && !this.configService.getConfigSync().facturacion_habilitada) {
      return false;
    }
    return this.permisosService.canAccess(tour.permisoKey);
  }

  detectarSeccionActual(url?: string): ManualSection | null {
    const cleanUrl = (url ?? this.router.url ?? '').split('?')[0];
    const permitidas = this.getSeccionesPermitidas();
    for (const sec of permitidas) {
      if (sec.routePrefixes?.some((p) => cleanUrl === p || cleanUrl.startsWith(p + '/'))) {
        return sec;
      }
    }
    return permitidas[0] || null;
  }

  abrirManualContextual(sectionId?: string): void {
    this.activeTourSubject.next(null);
    const permitidas = this.getSeccionesPermitidas();
    if (sectionId && permitidas.some((s) => s.id === sectionId)) {
      this.activeSectionIdSubject.next(sectionId);
    } else {
      const detected = this.detectarSeccionActual();
      this.activeSectionIdSubject.next(detected ? detected.id : 'flujo-general');
    }
    this.drawerOpenSubject.next(true);
  }

  seleccionarSeccion(sectionId: string): void {
    this.activeSectionIdSubject.next(sectionId);
  }

  cerrarManual(): void {
    this.drawerOpenSubject.next(false);
  }

  iniciarTour(tourId: string): void {
    const tour = TOURS_GUIADOS[tourId];
    if (!tour || !this.puedeEjecutarTour(tourId)) return;

    this.drawerOpenSubject.next(false);

    const currentPath = (this.router.url || '').split('?')[0];
    if (currentPath !== tour.route) {
      this.router.navigate([tour.route]).then(() => {
        if (isPlatformBrowser(this.platformId)) {
          setTimeout(() => {
            this.activeTourSubject.next({ tour, stepIndex: 0 });
          }, 550);
        }
      });
    } else {
      setTimeout(() => {
        this.activeTourSubject.next({ tour, stepIndex: 0 });
      }, 120);
    }
  }

  siguientePasoTour(): void {
    const state = this.activeTourSubject.value;
    if (!state) return;
    if (state.stepIndex + 1 < state.tour.steps.length) {
      this.activeTourSubject.next({ ...state, stepIndex: state.stepIndex + 1 });
    } else {
      this.activeTourSubject.next(null);
    }
  }

  anteriorPasoTour(): void {
    const state = this.activeTourSubject.value;
    if (!state) return;
    if (state.stepIndex > 0) {
      this.activeTourSubject.next({ ...state, stepIndex: state.stepIndex - 1 });
    }
  }

  finalizarTour(): void {
    this.activeTourSubject.next(null);
  }
}
