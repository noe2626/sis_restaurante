import { Component, HostListener, Inject, OnDestroy, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ManualSection } from '../../data/manual-data';
import { ActiveTourState, ManualAyudaService } from '../../services/manual-ayuda.service';
import { ConfiguracionSistemaService } from '../../services/configuracion-sistema.service';

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

@Component({
  selector: 'app-manual-ayuda',
  templateUrl: './manual-ayuda.component.html',
  styleUrl: './manual-ayuda.component.css'
})
export class ManualAyudaComponent implements OnInit, OnDestroy {
  abierto: boolean = false;
  nombreNegocio: string = 'POSComandex';
  searchText: string = '';

  secciones: ManualSection[] = [];
  seccionActivaId: string = 'flujo-general';
  seccionRutaActualId: string = '';
  faqAbiertaIndex: number | null = 0;

  // Estado del Tour Interactivo
  tourState: ActiveTourState | null = null;
  spotlightRect: SpotlightRect | null = null;
  tooltipStyle: Record<string, string> = {};

  private subs: Subscription[] = [];

  constructor(
    public manualService: ManualAyudaService,
    private configService: ConfiguracionSistemaService,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    this.subs.push(
      this.configService.config$.subscribe((cfg) => {
        this.nombreNegocio = cfg.nombre_negocio || 'POSComandex';
      })
    );

    this.subs.push(
      this.manualService.drawerOpen$.subscribe((open) => {
        this.abierto = open;
        if (open) {
          this.searchText = '';
          this.secciones = this.manualService.getSeccionesPermitidas();
          const detected = this.manualService.detectarSeccionActual();
          this.seccionRutaActualId = detected ? detected.id : '';
          this.faqAbiertaIndex = 0;
        }
      })
    );

    this.subs.push(
      this.manualService.activeSectionId$.subscribe((id) => {
        this.seccionActivaId = id;
        this.faqAbiertaIndex = 0;
      })
    );

    this.subs.push(
      this.manualService.activeTour$.subscribe((state) => {
        this.tourState = state;
        if (state && isPlatformBrowser(this.platformId)) {
          setTimeout(() => this.posicionarSpotlight(), 60);
        } else {
          this.spotlightRect = null;
        }
      })
    );
  }

  ngOnDestroy(): void {
    this.subs.forEach((s) => s.unsubscribe());
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (this.tourState) {
      if (event.key === 'Escape') {
        this.manualService.finalizarTour();
      } else if (event.key === 'ArrowRight' || event.key === 'Enter') {
        event.preventDefault();
        this.manualService.siguientePasoTour();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        this.manualService.anteriorPasoTour();
      }
      return;
    }

    if (this.abierto && event.key === 'Escape') {
      this.cerrar();
    }
  }

  @HostListener('window:resize')
  @HostListener('window:scroll')
  onViewportChange(): void {
    if (this.tourState) {
      this.posicionarSpotlight(false);
    }
  }

  get seccionesFiltradas(): ManualSection[] {
    const q = this.normalizarTexto(this.searchText);
    if (!q) return this.secciones;
    return this.secciones.filter((s) => {
      const haystack = this.normalizarTexto(
        [
          s.title,
          s.category,
          s.summary,
          ...s.keywords,
          ...s.steps.map((st) => st.title + ' ' + st.detail),
          ...s.faqs.map((f) => f.question + ' ' + f.answer)
        ].join(' ')
      );
      return haystack.includes(q);
    });
  }

  get categoriasAgrupadas(): Array<{ category: string; icon: string; items: ManualSection[] }> {
    const groups: Array<{ category: string; icon: string; items: ManualSection[] }> = [];
    for (const sec of this.seccionesFiltradas) {
      let grp = groups.find((g) => g.category === sec.category);
      if (!grp) {
        grp = { category: sec.category, icon: sec.categoryIcon, items: [] };
        groups.push(grp);
      }
      grp.items.push(sec);
    }
    return groups;
  }

  get seccionActiva(): ManualSection | null {
    const found = this.seccionesFiltradas.find((s) => s.id === this.seccionActivaId);
    if (found) return found;
    return this.seccionesFiltradas[0] || this.secciones[0] || null;
  }

  get puedeMostrarBotonIr(): boolean {
    const sec = this.seccionActiva;
    if (!sec || !sec.route) return false;
    const current = (this.router.url || '').split('?')[0];
    return current !== sec.route;
  }

  get tourStepActual() {
    if (!this.tourState) return null;
    return this.tourState.tour.steps[this.tourState.stepIndex] || null;
  }

  get tourProgresoPct(): number {
    if (!this.tourState || this.tourState.tour.steps.length === 0) return 0;
    return Math.round(((this.tourState.stepIndex + 1) / this.tourState.tour.steps.length) * 100);
  }

  seleccionar(sec: ManualSection): void {
    this.manualService.seleccionarSeccion(sec.id);
  }

  cerrar(): void {
    this.manualService.cerrarManual();
  }

  irASeccion(sec: ManualSection): void {
    if (!sec.route) return;
    this.manualService.cerrarManual();
    this.router.navigate([sec.route]);
  }

  iniciarTourActual(tourId?: string): void {
    if (!tourId) return;
    this.manualService.iniciarTour(tourId);
  }

  toggleFaq(idx: number): void {
    this.faqAbiertaIndex = this.faqAbiertaIndex === idx ? null : idx;
  }

  imprimirGuiaActual(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const sec = this.seccionActiva;
    if (!sec) return;

    const stepsHtml = sec.steps
      .map(
        (st, idx) => `
          <div class="step">
            <div class="num">${idx + 1}</div>
            <div>
              <div class="st-title">${this.escapeHtml(st.title)}</div>
              <div class="st-detail">${this.escapeHtml(st.detail)}</div>
            </div>
          </div>`
      )
      .join('');

    const tipsHtml = sec.tips.length
      ? `<h3>Consejos y notas importantes</h3><ul>${sec.tips.map((t) => `<li>${this.escapeHtml(t.text)}</li>`).join('')}</ul>`
      : '';

    const faqsHtml = sec.faqs.length
      ? `<h3>Preguntas frecuentes</h3>${sec.faqs.map((f) => `<p><strong>${this.escapeHtml(f.question)}</strong><br>${this.escapeHtml(f.answer)}</p>`).join('')}`
      : '';

    const popup = window.open('', '_blank', 'width=820,height=900');
    if (!popup) return;
    popup.document.write(`
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8">
        <title>Manual — ${this.escapeHtml(sec.title)}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; padding: 28px 34px; line-height: 1.5; }
          .head { border-bottom: 3px solid #f97316; padding-bottom: 12px; margin-bottom: 20px; }
          .brand { font-size: 12px; text-transform: uppercase; letter-spacing: .08em; color: #0b1e3d; font-weight: 700; }
          h1 { margin: 4px 0 6px; font-size: 22px; color: #0b1e3d; }
          .sum { color: #475569; font-size: 14px; margin: 0; }
          h3 { color: #0b1e3d; margin-top: 22px; font-size: 15px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
          .step { display: flex; gap: 12px; margin: 12px 0; padding: 10px 12px; border: 1px solid #e2e8f0; border-radius: 8px; }
          .num { width: 26px; height: 26px; border-radius: 50%; background: #0b1e3d; color: #fff; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0; font-size: 13px; }
          .st-title { font-weight: 700; margin-bottom: 2px; font-size: 14px; }
          .st-detail { font-size: 13px; color: #334155; }
          ul { padding-left: 20px; font-size: 13px; }
          p { font-size: 13px; }
          @media print { body { padding: 12px; } }
        </style>
      </head>
      <body>
        <div class="head">
          <div class="brand">${this.escapeHtml(this.nombreNegocio)} · Manual de Operación</div>
          <h1>${this.escapeHtml(sec.title)}</h1>
          <p class="sum">${this.escapeHtml(sec.summary)}</p>
        </div>
        <h3>Paso a paso</h3>
        ${stepsHtml}
        ${tipsHtml}
        ${faqsHtml}
      </body>
      </html>
    `);
    popup.document.close();
    popup.focus();
    setTimeout(() => popup.print(), 250);
  }

  private posicionarSpotlight(scrollToTarget: boolean = true): void {
    if (!isPlatformBrowser(this.platformId) || !this.tourState) return;
    const step = this.tourStepActual;
    if (!step) return;

    const el = step.selector ? (document.querySelector(step.selector) as HTMLElement | null) : null;
    if (!el) {
      this.spotlightRect = null;
      this.tooltipStyle = {
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)'
      };
      return;
    }

    if (scrollToTarget) {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      } catch {}
    }

    const compute = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) {
        this.spotlightRect = null;
        this.tooltipStyle = {
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)'
        };
        return;
      }

      const pad = 8;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const sTop = Math.max(4, rect.top - pad);
      const sLeft = Math.max(4, rect.left - pad);
      const sWidth = Math.min(vw - sLeft - 4, rect.width + pad * 2);
      const sHeight = Math.min(vh - sTop - 4, rect.height + pad * 2);

      this.spotlightRect = { top: sTop, left: sLeft, width: sWidth, height: sHeight };

      // Posicionar tarjeta de explicación sin salirse del viewport
      const cardW = Math.min(370, vw - 24);
      const cardH = 220;
      const gap = 14;

      let top = sTop + sHeight + gap;
      let left = sLeft + sWidth / 2 - cardW / 2;

      if (step.placement === 'right' && sLeft + sWidth + gap + cardW <= vw - 12) {
        left = sLeft + sWidth + gap;
        top = Math.min(Math.max(16, sTop), vh - cardH - 16);
      } else if (step.placement === 'left' && sLeft - gap - cardW >= 12) {
        left = sLeft - gap - cardW;
        top = Math.min(Math.max(16, sTop), vh - cardH - 16);
      } else if (step.placement === 'top' && sTop - gap - cardH >= 12) {
        top = sTop - gap - cardH;
      } else if (step.placement === 'center' || top + cardH > vh - 12) {
        if (sTop - gap - cardH >= 12) {
          top = sTop - gap - cardH;
        } else {
          top = Math.max(16, Math.min(vh - cardH - 16, vh / 2 - cardH / 2));
        }
      }

      left = Math.max(12, Math.min(vw - cardW - 12, left));
      top = Math.max(12, Math.min(vh - cardH - 12, top));

      this.tooltipStyle = {
        top: `${Math.round(top)}px`,
        left: `${Math.round(left)}px`,
        width: `${Math.round(cardW)}px`,
        transform: 'none'
      };
    };

    compute();
    if (scrollToTarget) {
      setTimeout(compute, 280);
    }
  }

  private normalizarTexto(str: string): string {
    return (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  private escapeHtml(str: string): string {
    return (str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
