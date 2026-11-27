"""Shared helpers for the HITO landmark builder scripts (issues #18 / #131).

Each `hitoNN_*.py` stays a self-contained, reproducible headless-Blender
script (repo convention); this module only centralizes the boilerplate they
all repeat: scene reset, the max-4 principled materials, low-poly primitive
builders (box / cyl / cone / torus / sphere, all parented with preserved
world transform) and the glTF export + triangle report.

Blender Z-up here; the glTF exporter converts to Y-up. Origin of every
landmark is the center of its base (z = 0).
"""

import math

import bpy

try:
    # Real headless run: `blender -b -P scripts/blender/hitoNN_foo.py`
    from paths import out_path  # noqa: F401  (re-exported for scripts)
except ImportError:  # pragma: no cover - exec()ed in-process by another script
    import os
    import sys

    _d = os.path.dirname(os.path.abspath(sys.argv[-1]))
    if _d not in sys.path:
        sys.path.insert(0, _d)
    from paths import out_path


def new_scene():
    """Fresh empty metric scene; returns (scene, root_empty)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0
    return scene


def mat(name, hexcol, rough, metal, emit=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit is not None:
        bsdf.inputs['Emission Color'].default_value = c
        bsdf.inputs['Emission Strength'].default_value = emit
    return m


def _parent(parent, obj):
    obj.parent = parent
    obj.matrix_parent_inverse = parent.matrix_world.inverted()
    return obj


def holder(scene, name, parent, loc=(0, 0, 0)):
    h = bpy.data.objects.new(name, None)
    h.empty_display_size = 0.3
    scene.collection.objects.link(h)
    h.location = loc
    if parent is not None:
        _parent(parent, h)
    return h


def box(name, sx, sy, sz, parent, loc, rot=(0, 0, 0), material=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = (sx, sy, sz)
    if material is not None:
        o.data.materials.append(material)
    return _parent(parent, o)


def cyl(name, r, depth, verts, parent, loc, rot=(0, 0, 0), material=None):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    if material is not None:
        o.data.materials.append(material)
    return _parent(parent, o)


def cone(name, r1, r2, depth, verts, parent, loc, rot=(0, 0, 0), material=None):
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=r1, radius2=r2, depth=depth,
        location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    if material is not None:
        o.data.materials.append(material)
    return _parent(parent, o)


def torus(name, major, minor, segs, parent, loc, rot=(0, 0, 0), material=None):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=segs, minor_segments=6, major_radius=major,
        minor_radius=minor, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    if material is not None:
        o.data.materials.append(material)
    return _parent(parent, o)


def sphere(name, r, parent, loc, material=None):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=12, ring_count=8, radius=r, location=loc)
    o = bpy.context.active_object
    o.name = name
    if material is not None:
        o.data.materials.append(material)
    return _parent(parent, o)


def walk(o):
    """Depth-first iteration over an object hierarchy."""
    yield o
    for c in o.children:
        yield from walk(c)


def export_landmark(root, out_glb):
    """Apply modifiers, export the ROOT hierarchy to GLB (no cameras/lights,
    no Draco at export time — Draco, when needed, is applied afterwards with
    gltf-pipeline per docs/blender/README.md), and print the tri report."""
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    for o in walk(root):
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_draco_mesh_compression_enable=False,
        export_cameras=False,
        export_lights=False,
    )
    meshes = [o for o in walk(root) if o.type == 'MESH']
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
    print(f'EXPORTED {out_glb}')
    print(f'tris (pre-export): {tris}')
    return tris
