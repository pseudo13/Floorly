import { Injectable } from '@angular/core';
import { Subject, Observable } from 'rxjs';
import type { StoreWithEstimates } from './models';

/** Shared service to communicate between StoreList and MapView components */
@Injectable({ providedIn: 'root' })
export class MapService {
  private highlightSource = new Subject<StoreWithEstimates>();

  /** Call this when a store card is clicked — triggers map highlight */
  requestHighlight(item: StoreWithEstimates): void {
    this.highlightSource.next(item);
  }

  /** Observable for components that want to react to store selections */
  getHighlight$(): Observable<StoreWithEstimates> {
    return this.highlightSource.asObservable();
  }
}
