pose(0)
T = Vector((R.x + 0.1, R.y - 0.1, 0.40))
co.location = (DX + (1.6), -2.1, 0.6)
co.rotation_quaternion = (T + Vector((-0.4, 0, 0.28)) - co.location).to_track_quat("-Z", "Y")
cam.lens = 40
cam.dof.use_dof = True
cam.dof.focus_distance = (T - co.location).length - 0.12
cam.dof.aperture_fstop = 1.6
