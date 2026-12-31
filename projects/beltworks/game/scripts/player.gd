class_name Player extends CharacterBody3D
## First-person body that can also fly.

const EYE := 1.6
var cam := Camera3D.new()
var flying := false
var active := false          # false while a menu is open
var sens := 0.0022
var last_space := -10.0
var yaw := 0.0
var pitch := 0.0
var bob := 0.0


func _ready() -> void:
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.35
	cap.height = 1.75
	cs.shape = cap
	cs.position.y = 0.875
	add_child(cs)
	cam.position.y = EYE
	cam.fov = 78
	cam.far = 900
	cam.near = 0.08
	add_child(cam)
	collision_layer = 2
	collision_mask = 1


func look(rel: Vector2) -> void:
	yaw = wrapf(yaw - rel.x * sens, -PI, PI)
	pitch = clampf(pitch - rel.y * sens, -1.55, 1.55)


func jump_pressed() -> void:
	var now := Time.get_ticks_msec() / 1000.0
	if now - last_space < 0.3:
		set_flying(not flying)
		last_space = -10.0
	else:
		last_space = now


func set_flying(f: bool) -> void:
	flying = f
	velocity = Vector3.ZERO


func facing() -> int:
	## 0 -Z, 1 +X, 2 +Z, 3 -X
	return posmod(roundi(-yaw / (PI / 2)), 4)


func _physics_process(delta: float) -> void:
	rotation.y = yaw
	cam.rotation.x = pitch
	var inp := Vector2.ZERO
	var up := 0.0
	var fast := false
	if active:
		inp.x = float(Input.is_physical_key_pressed(KEY_D)) - float(Input.is_physical_key_pressed(KEY_A))
		inp.y = float(Input.is_physical_key_pressed(KEY_S)) - float(Input.is_physical_key_pressed(KEY_W))
		up = float(Input.is_physical_key_pressed(KEY_SPACE)) - float(Input.is_physical_key_pressed(KEY_CTRL))
		fast = Input.is_physical_key_pressed(KEY_SHIFT)
	inp = inp.limit_length()
	var dir := Basis(Vector3.UP, yaw) * Vector3(inp.x, 0, inp.y)
	if flying:
		var speed := 34.0 if fast else 14.0
		var want := dir * speed + Vector3.UP * up * speed * 0.7
		velocity = velocity.lerp(want, 1.0 - exp(-delta * 9.0))
		move_and_slide()
		if is_on_floor() and up < 0.0:
			flying = false
	else:
		var speed := 10.0 if fast else 6.0
		var want := dir * speed
		var k := 1.0 - exp(-delta * (14.0 if is_on_floor() else 5.0))
		velocity.x = lerpf(velocity.x, want.x, k)
		velocity.z = lerpf(velocity.z, want.z, k)
		if is_on_floor():
			velocity.y = 8.2 if up > 0.0 else -0.5
			bob += Vector2(velocity.x, velocity.z).length() * delta
		else:
			velocity.y -= 21.0 * delta
		var before := global_position
		move_and_slide()
		_step_up(before, want * delta)
	if global_position.y < -5.0 or absf(global_position.x) > 300.0 or absf(global_position.z) > 300.0:
		global_position = Vector3(0, 2, 6)
		velocity = Vector3.ZERO
	global_position.y = minf(global_position.y, 80.0)
	cam.position.y = EYE + (sin(bob * 1.9) * 0.035 if not flying else 0.0)


func _step_up(before: Vector3, want: Vector3) -> void:
	## Walk straight up onto conveyors instead of having to jump.
	if not is_on_wall() or not is_on_floor() or want.length() < 0.001:
		return
	var up := Vector3(0, 0.65, 0)
	var start := Transform3D(global_basis, before)
	if test_move(start, up) or test_move(start.translated(up), want.normalized() * 0.15):
		return
	global_position = before + up + want.normalized() * 0.15
	apply_floor_snap()


static func avatar(name_text: String, c: Color) -> Node3D:
	var root := Node3D.new()
	var m := MB.new()
	m.paint(c).box(Vector3(0, .85, 0), Vector3(.62, .7, .42), .85)
	m.paint(Color("eef1f6")).box(Vector3(0, 1.48, 0), Vector3(.56, .46, .48), .9)
	m.paint(Color("10131a")).box(Vector3(0, 1.5, -.23), Vector3(.44, .22, .05))
	m.paint(Color("8ff0ff"), 1.6).box(Vector3(-.1, 1.5, -.262), Vector3(.08, .1, .02)).box(Vector3(.1, 1.5, -.262), Vector3(.08, .1, .02))
	m.paint(Color("5b6678"))
	for x in [-1, 1]:
		m.box(Vector3(x * .4, .85, 0), Vector3(.16, .56, .2)).box(Vector3(x * .16, .25, 0), Vector3(.2, .5, .26))
	m.paint(c, .6).box(Vector3(0, .9, .28), Vector3(.4, .5, .18))
	var mi := MeshInstance3D.new()
	mi.mesh = m.done()
	var mat := ShaderMaterial.new()
	mat.shader = load("res://shaders/toon.gdshader")
	mi.material_override = mat
	root.add_child(mi)
	var l := Label3D.new()
	l.text = name_text
	l.font_size = 64
	l.pixel_size = 0.005
	l.outline_size = 18
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.position.y = 2.1
	root.add_child(l)
	return root
