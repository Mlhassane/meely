import type { Route } from '../types';

export type { Route };

/** Clé stable d'une route (clés React, transitions, débogage). */
export function routeKey(route: Route): string {
  switch (route.name) {
    case 'conversation':
      // Clé par adresse : un replace (thread créé) ne remonte pas l'écran.
      return `conversation-${route.address}`;
    default:
      return route.name;
  }
}
