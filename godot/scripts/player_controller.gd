extends CharacterBody3D
class_name RunnerPlayer

signal crashed
signal jump_started
signal slide_started

const LANE_POSITIONS: Array[float] = [-2.7, 0.0, 2.7]
const RUN_SPEED := 10.5
const LANE_RESPONSE := 13.0
const JUMP_SPEED := 8.2
const GRAVITY := 22.0

var lane_index := 1
var active := false
var alive := true
var slide_time := 0.0
var jump_time := 0.0
var swipe_origin := Vector2.ZERO
var swipe_tracking := false
var visual_root: Node3D
var left_leg: Node3D
var right_leg: Node3D
var left_arm: Node3D
var right_arm: Node3D
var capsule_shape: CapsuleShape3D
var collision_node: CollisionShape3D
var animation_clock := 0.0

func _ready() -> void:
	collision_layer = 1
	collision_mask = 1
	_build_character()
	set_physics_process(true)
	add_to_group("runner_player")

func _build_character() -> void:
	capsule_shape = CapsuleShape3D.new()
	capsule_shape.radius = 0.38
	capsule_shape.height = 1.8
	collision_node = CollisionShape3D.new()
	collision_node.name = "RunnerCollision"
	collision_node.shape = capsule_shape
	collision_node.position.y = 0.9
	add_child(collision_node)

	visual_root = Node3D.new()
	visual_root.name = "CharacterVisual"
	add_child(visual_root)

	_add_capsule(visual_root, Vector3(0, 1.08, 0), Vector3(0.48, 0.82, 0.32), Color(0.10, 0.13, 0.16))
	_add_sphere(visual_root, Vector3(0, 1.82, 0), 0.23, Color(0.72, 0.48, 0.34))
	_add_box(visual_root, Vector3(0, 1.02, 0.22), Vector3(0.52, 0.72, 0.08), Color(0.12, 0.34, 0.48))
	left_leg = _make_limb(Vector3(-0.16, 0.72, 0), Color(0.18, 0.24, 0.31))
	right_leg = _make_limb(Vector3(0.16, 0.72, 0), Color(0.18, 0.24, 0.31))
	left_arm = _make_limb(Vector3(-0.34, 1.32, 0), Color(0.10, 0.13, 0.16), true)
	right_arm = _make_limb(Vector3(0.34, 1.32, 0), Color(0.10, 0.13, 0.16), true)

func _make_limb(origin: Vector3, tint: Color, arm := false) -> Node3D:
	var pivot := Node3D.new()
	pivot.position = origin
	visual_root.add_child(pivot)
	var mesh := CapsuleMesh.new()
	mesh.radius = 0.105 if arm else 0.13
	mesh.height = 0.66 if arm else 0.78
	var part := MeshInstance3D.new()
	part.mesh = mesh
	part.position.y = -mesh.height * 0.35
	part.material_override = _material(tint)
	pivot.add_child(part)
	return pivot

func _add_capsule(parent: Node3D, origin: Vector3, size: Vector3, tint: Color) -> void:
	var mesh := CapsuleMesh.new()
	mesh.radius = size.x
	mesh.height = maxf(size.y, size.x * 2.0)
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.position = origin
	node.material_override = _material(tint)
	parent.add_child(node)

func _add_sphere(parent: Node3D, origin: Vector3, radius: float, tint: Color) -> void:
	var mesh := SphereMesh.new()
	mesh.radius = radius
	mesh.height = radius * 2.0
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.position = origin
	node.material_override = _material(tint)
	parent.add_child(node)

func _add_box(parent: Node3D, origin: Vector3, size: Vector3, tint: Color) -> void:
	var mesh := BoxMesh.new()
	mesh.size = size
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.position = origin
	node.material_override = _material(tint)
	parent.add_child(node)

func _material(tint: Color) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = tint
	material.roughness = 0.78
	return material

func set_active(value: bool) -> void:
	active = value
	if not value:
		velocity = Vector3.ZERO

func reset_runner() -> void:
	lane_index = 1
	position = Vector3.ZERO
	velocity = Vector3.ZERO
	slide_time = 0.0
	jump_time = 0.0
	alive = true
	active = true
	capsule_shape.height = 1.8
	collision_node.position.y = 0.9
	visual_root.scale = Vector3.ONE

func _unhandled_input(event: InputEvent) -> void:
	if not active or not alive:
		return
	if event is InputEventScreenTouch:
		if event.pressed:
			swipe_origin = event.position
			swipe_tracking = true
		else:
			if swipe_tracking:
				var swipe_delta: Vector2 = (event as InputEventScreenTouch).position - swipe_origin
				if swipe_delta.length() > 28.0:
					if absf(swipe_delta.x) > absf(swipe_delta.y):
						change_lane(1 if swipe_delta.x > 0.0 else -1)
					elif swipe_delta.y < 0.0:
						jump()
					else:
						slide()
			swipe_tracking = false
	elif event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_LEFT: change_lane(-1)
			KEY_RIGHT: change_lane(1)
			KEY_UP, KEY_SPACE: jump()
			KEY_DOWN: slide()

func change_lane(direction: int) -> void:
	lane_index = clampi(lane_index + direction, 0, 2)

func jump() -> void:
	if is_on_floor() and slide_time <= 0.0:
		velocity.y = JUMP_SPEED
		jump_time = 0.42
		jump_started.emit()

func slide() -> void:
	if is_on_floor() and slide_time <= 0.0:
		slide_time = 0.72
		capsule_shape.height = 0.92
		collision_node.position.y = 0.46
		visual_root.scale.y = 0.62
		slide_started.emit()

func can_clear_obstacle(kind: String) -> bool:
	if kind == "jump":
		return jump_time > 0.08 and velocity.y > 0.0
	if kind == "slide":
		return slide_time > 0.0
	return false

func crash() -> void:
	if not alive:
		return
	alive = false
	active = false
	velocity = Vector3.ZERO
	crashed.emit()

func _physics_process(delta: float) -> void:
	if not active or not alive:
		return
	animation_clock += delta
	if not is_on_floor():
		velocity.y -= GRAVITY * delta
	else:
		if velocity.y < 0.0:
			velocity.y = 0.0
		if velocity.y <= 0.0:
			jump_time = 0.0
	velocity.x = move_toward(velocity.x, 0.0, 30.0 * delta)
	var target_x := LANE_POSITIONS[lane_index]
	position.x = move_toward(position.x, target_x, LANE_RESPONSE * delta)
	if slide_time > 0.0:
		slide_time = maxf(0.0, slide_time - delta)
		if slide_time == 0.0:
			capsule_shape.height = 1.8
			collision_node.position.y = 0.9
			visual_root.scale.y = 1.0
	if jump_time > 0.0:
		jump_time = maxf(0.0, jump_time - delta)
	velocity.z = 0.0
	move_and_slide()
	var swing := sin(animation_clock * 12.0) * (0.55 if is_on_floor() else 0.12)
	left_leg.rotation.x = swing
	right_leg.rotation.x = -swing
	left_arm.rotation.x = -swing * 0.8
	right_arm.rotation.x = swing * 0.8
