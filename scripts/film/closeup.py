pose(0)
T = Vector((R.x + 0.1, R.y - 0.1, 0.40))
co.location = (DX + (0.5), -2.6, 0.5)
co.rotation_quaternion = (T + Vector((-0.85, 0, 0.16)) - co.location).to_track_quat("-Z", "Y")
cam.lens = 36
cam.dof.use_dof = True
cam.dof.focus_distance = (T - co.location).length - 0.12
cam.dof.aperture_fstop = 1.6
