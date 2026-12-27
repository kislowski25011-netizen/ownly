for o in list(root.children_recursive) + [root]:
    o.hide_render = True
s.energy = 0.10
s.color = (0.55, 0.68, 1)
bg.inputs[0].default_value = (0.13, 0.24, 0.55, 1)
bg.inputs[1].default_value = 0.42
M["glass"] = mat("glass", "#ffffff", 0.3)
b = M["glass"].node_tree.nodes["Principled BSDF"]
b.inputs["Emission Color"].default_value = (1, 0.62, 0.28, 1)
b.inputs["Emission Strength"].default_value = 14
cube("lp", (DX - 0.92, -0.05, Z + 1.85), (0.07, 0.1, 0.07), "brass", 0.006)
cube("lg", (DX - 0.92, -0.13, Z + 1.83), (0.11, 0.11, 0.2), "glass", 0.02)
cube("lt", (DX - 0.92, -0.13, Z + 1.945), (0.14, 0.14, 0.02), "brass", 0.004)
cube("lu", (DX - 0.92, -0.13, Z + 1.72), (0.14, 0.14, 0.02), "brass", 0.004)
pl = bpy.data.lights.new("p", "POINT")
pl.energy = 42
pl.color = (1, 0.62, 0.32)
pl.shadow_soft_size = 0.07
po = bpy.data.objects.new("p", pl)
C.objects.link(po)
po.location = (DX - 0.92, -0.3, Z + 1.8)
co.location = (-0.55, -5.0, 1.25)
co.rotation_euler = (math.radians(89.5), 0, 0)
cam.lens = 33
sc.view_settings.exposure = 0.9
if W < H:
    co.location = (DX - 0.1, -5.3, 1.75)
    cam.lens = 36
