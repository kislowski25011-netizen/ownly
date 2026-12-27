# The entrance behind the overview: no parcel, the door in the upper part, room for words on the wall and for a panel on
# the pavement. EVENING=1 gives the picture for the dark look.
evening = os.environ.get("EVENING") == "1"
if evening:
    exec(open("dusk.py").read())
    s.energy = 0.08
    pl.energy = 30
    sc.view_settings.exposure = 0.45
else:
    for o in list(root.children_recursive) + [root]:
        o.hide_render = True
    s.energy = 4.2
    sc.view_settings.exposure = 0.8
co.rotation_mode = "XYZ"
co.rotation_euler = (math.radians(90), 0, 0)
if W >= H:
    co.location = (0.02, -4.7, 1.3)
    cam.lens = 31
    cam.shift_y = -0.105
else:
    co.location = (1.2, -6.4, 1.3)
    cam.lens = 23.2
    cam.shift_y = 0.33
