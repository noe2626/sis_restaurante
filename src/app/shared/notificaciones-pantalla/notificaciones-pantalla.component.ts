import { Component } from '@angular/core';
import { Observable } from 'rxjs';
import {
  NotificacionPantalla,
  NotificacionesPantallaService
} from '../../services/notificaciones-pantalla.service';

@Component({
  selector: 'app-notificaciones-pantalla',
  templateUrl: './notificaciones-pantalla.component.html',
  styleUrl: './notificaciones-pantalla.component.css'
})
export class NotificacionesPantallaComponent {
  notificaciones$: Observable<NotificacionPantalla[]>;

  constructor(private notificacionesService: NotificacionesPantallaService) {
    this.notificaciones$ = this.notificacionesService.notificaciones$;
  }

  onClickNotificacion(n: NotificacionPantalla): void {
    if (n.onClick) {
      try {
        n.onClick();
      } catch (e) {
        console.error('Error al ejecutar acción de notificación:', e);
      }
    }
    this.notificacionesService.cerrar(n.id);
  }

  cerrar(event: Event, id: number): void {
    event.stopPropagation();
    this.notificacionesService.cerrar(id);
  }

  trackById(_index: number, item: NotificacionPantalla): number {
    return item.id;
  }
}
