import { createContext, useContext } from 'react';
import type { Object3D } from 'three';
import type { NamedNodeMap } from './loaders/types';

/**
 * Contexto que publica el mapa de nodos nombrados de un BlenderAsset a todo
 * su subárbol de React. Vive en su propio módulo para que los hooks puedan
 * importarlo sin acoplarse al componente.
 */
export const NamedNodesContext = createContext<NamedNodeMap>({});

/**
 * Devuelve el nodo nombrado `name` dentro del BlenderAsset ancestral.
 * Ejemplo: anclar un hijo a "Spire" del monolito → useNamedNode('Spire').
 */
export function useNamedNode(name: string): Object3D | null {
  const nodes = useContext(NamedNodesContext);
  return nodes[name] ?? null;
}

/** Mapa completo de nodos nombrados del BlenderAsset ancestral. */
export function useNamedNodes(): NamedNodeMap {
  return useContext(NamedNodesContext);
}
