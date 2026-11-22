/**
 * Bus de eventos pub/sub genérico y tipado, agnóstico de React y Three.js.
 *
 * Regla de oro: cualquier comunicación entre sistemas que no sea estado
 * persistente (stores) viaja por aquí. Eso mantiene las capas desacopladas:
 * la escena emite, la UI o los sistemas de dominio consumen, y nadie
 * importa a nadie directamente.
 */
export type EventHandler<Payload> = (payload: Payload) => void;
export type Unsubscribe = () => void;

export class TypedEventBus<Events extends object> {
  private readonly handlers = new Map<keyof Events, Set<EventHandler<never>>>();

  /** Suscribe un handler y devuelve la función de desuscripción. */
  on<K extends keyof Events>(event: K, handler: EventHandler<Events[K]>): Unsubscribe {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as EventHandler<never>);
    return () => this.off(event, handler);
  }

  /** Suscribe un handler que se auto-remove tras la primera emisión. */
  once<K extends keyof Events>(event: K, handler: EventHandler<Events[K]>): Unsubscribe {
    const off = this.on(event, (payload) => {
      off();
      handler(payload);
    });
    return off;
  }

  off<K extends keyof Events>(event: K, handler: EventHandler<Events[K]>): void {
    this.handlers.get(event)?.delete(handler as EventHandler<never>);
  }

  /**
   * Emite un evento. Los handlers se ejecutan sobre una copia del set (un
   * handler puede desuscribirse a sí mismo durante la emisión) y cada uno
   * queda aislado: un error no rompe al resto ni al emisor.
   */
  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const handler of [...set]) {
      try {
        (handler as EventHandler<Events[K]>)(payload);
      } catch (error) {
        console.error(`[event-bus] el handler de "${String(event)}" lanzó un error`, error);
      }
    }
  }

  listenerCount<K extends keyof Events>(event: K): number {
    return this.handlers.get(event)?.size ?? 0;
  }

  clear(): void {
    this.handlers.clear();
  }
}
