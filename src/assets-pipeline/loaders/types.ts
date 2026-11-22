import type { AnimationClip, Group, Material, Object3D } from 'three';

/** Mapa nombre→nodo: los nodos nombrados en Blender llegan aquí. */
export type NamedNodeMap = Record<string, Object3D>;

/** Resultado normalizado de un .glb de Blender, listo para consumir. */
export interface BlenderModel {
  scene: Group;
  nodes: NamedNodeMap;
  materials: Record<string, Material>;
  animations: AnimationClip[];
}
