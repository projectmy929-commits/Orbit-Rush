extends CharacterBody3D
class_name RunnerPlayer

signal crashed
signal jump_started
signal slide_started

const LANE_POSITIONS: Array[float] = [-2.7, 0.0, 2.7]
const LANE_RESPONSE := 13.0
const JUMP_SPEED := 8.2
const GRAVITY := 22.0

# Assign a licensed, rigged GLB scene here when one is added to the project.
# The procedural runner remains the safe fallback when this export is empty.
@export var character_model: PackedScene
@export var run_animation_names: PackedStringArray = PackedStringArray(["run", "Run", "walk", "Walk"])
@export var jump_animation_names: PackedStringArray = PackedStringArray(["jump", "Jump"])
@export var slide_animation_names: PackedStringArray = PackedStringArray(["slide", "Slide"])
@export var land_animation_names: PackedStringArray = PackedStringArray(["land", "Land"])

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
var outfit_material: StandardMaterial3D
var animation_player: AnimationPlayer
var current_model_animation := ""
var selected_skin := "arjun"
var equipped_ability := "none"
var cloth_pivots: Array[Node3D] = []
var cloth_angles: Array[float] = []
var cloth_angular_velocities: Array[float] = []
var cloth_material: StandardMaterial3D
var cloth_quality := "medium"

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

	if character_model != null:
		var model_instance := character_model.instantiate()
		model_instance.name = "ImportedCharacterGLB"
		visual_root.add_child(model_instance)
		animation_player = _find_animation_player(model_instance)
		_play_model_animation(run_animation_names)
		return

	_build_procedural_character()

func _build_procedural_character() -> void:
	_add_capsule(visual_root, Vector3(0, 1.08, 0), Vector3(0.48, 0.82, 0.32), Color(0.10, 0.13, 0.16))
	_add_sphere(visual_root, Vector3(0, 1.82, 0), 0.23, Color(0.72, 0.48, 0.34))
	outfit_material = _material(Color(0.12, 0.34, 0.48))
	_add_box(visual_root, Vector3(0, 1.02, 0.22), Vector3(0.52, 0.72, 0.08), outfit_material)
	left_leg = _make_limb(Vector3(-0.16, 0.72, 0), Color(0.18, 0.24, 0.31))
	right_leg = _make_limb(Vector3(0.16, 0.72, 0), Color(0.18, 0.24, 0.31))
	left_arm = _make_limb(Vector3(-0.34, 1.32, 0), Color(0.10, 0.13, 0.16), true)
	right_arm = _make_limb(Vector3(0.34, 1.32, 0), Color(0.10, 0.13, 0.16), true)
	_build_cloth_secondary_motion()

func _build_cloth_secondary_motion() -> void:
	cloth_material = StandardMaterial3D.new()
	cloth_material.albedo_color = Color(0.10, 0.20, 0.25)
	cloth_material.roughness = 0.96
	cloth_material.metallic = 0.0
	cloth_material.cull_mode = BaseMaterial3D.CULL_DISABLED
	var fabric_normal_image := Image.create(32, 32, false, Image.FORMAT_RGBA8)
	var fabric_roughness_image := Image.create(32, 32, false, Image.FORMAT_RGBA8)
	for y in range(32):
		for x in range(32):
			var weave_x := sin(float(x) * 1.42 + float(y) * 0.08) * 0.012
			var weave_y := cos(float(y) * 1.31 + float(x) * 0.06) * 0.012
			fabric_normal_image.set_pixel(x, y, Color(0.5 + weave_x, 0.5 + weave_y, 0.999, 1.0))
			var roughness_value := 0.88 + float((x * 7 + y * 11) % 9) * 0.012
			fabric_roughness_image.set_pixel(x, y, Color(roughness_value, roughness_value, roughness_value, 1.0))
	cloth_material.normal_enabled = true
	cloth_material.normal_texture = ImageTexture.create_from_image(fabric_normal_image)
	cloth_material.normal_scale = 0.10
	cloth_material.roughness_texture = ImageTexture.create_from_image(fabric_roughness_image)
	var parent: Node3D = Node3D.new()
	parent.name = "DynamicFabricAnchor"
	parent.position = Vector3(0.0, 1.40, -0.20)
	visual_root.add_child(parent)
	for index in range(3):
		var pivot := Node3D.new()
		pivot.name = "FabricSpringSegment_%d" % index
		if index > 0:
			pivot.position.y = -0.17
		parent.add_child(pivot)
		var fabric_mesh := BoxMesh.new()
		fabric_mesh.size = Vector3(0.32, 0.19, 0.025)
		var fabric := MeshInstance3D.new()
		fabric.name = "FabricPanel_%d" % index
		fabric.mesh = fabric_mesh
		fabric.position.y = -0.095
		fabric.material_override = cloth_material
		fabric.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		pivot.add_child(fabric)
		cloth_pivots.append(pivot)
		cloth_angles.append(0.0)
		cloth_angular_velocities.append(0.0)
		parent = pivot

func set_graphics_quality(preset: String) -> void:
	cloth_quality = preset if preset in ["low", "medium", "high"] else "medium"

func _update_cloth_secondary_motion(delta: float, lateral_velocity: float, grounded: bool, just_landed: bool) -> void:
	if cloth_pivots.is_empty():
		return
	var active_segments := 2 if cloth_quality == "low" else 3
	var wind := sin(animation_clock * 1.65) * (0.055 if cloth_quality == "low" else 0.085)
	var turn_force := clampf(-lateral_velocity * 0.035, -0.24, 0.24)
	var vertical_force := clampf(velocity.y * 0.018, -0.18, 0.18)
	for index in range(cloth_pivots.size()):
		var target := wind + turn_force + vertical_force
		target += sin(animation_clock * 12.0 + float(index) * 0.72) * (0.035 if grounded else 0.11)
		if slide_time > 0.0:
			target -= 0.08
		if just_landed:
			cloth_angular_velocities[index] -= 0.55 / float(index + 1)
		if index < active_segments:
			var stiffness := 19.0 if cloth_quality == "low" else (24.0 if cloth_quality == "medium" else 30.0)
			var damping := 7.5 if cloth_quality != "high" else 8.8
			var acceleration := (target - cloth_angles[index]) * stiffness - cloth_angular_velocities[index] * damping
			cloth_angular_velocities[index] += acceleration * delta
			cloth_angles[index] += cloth_angular_velocities[index] * delta
			cloth_angles[index] = clampf(cloth_angles[index], -0.48, 0.48)
		else:
			cloth_angles[index] = move_toward(cloth_angles[index], 0.0, delta * 2.0)
			cloth_angular_velocities[index] = 0.0
		cloth_pivots[index].rotation.x = cloth_angles[index]

func get_cloth_diagnostics() -> Dictionary:
	var maximum_angle := 0.0
	for angle in cloth_angles:
		maximum_angle = maxf(maximum_angle, absf(angle))
	return {
		"panelCount": cloth_pivots.size(),
		"activeSegments": 2 if cloth_quality == "low" else cloth_pivots.size(),
		"quality": cloth_quality,
		"maxAngle": maximum_angle
	}

func _find_animation_player(root: Node) -> AnimationPlayer:
	if root is AnimationPlayer:
		return root as AnimationPlayer
	for child in root.get_children():
		var found := _find_animation_player(child)
		if found != null:
			return found
	return null

func _play_model_animation(candidates: PackedStringArray) -> void:
	if animation_player == null:
		return
	for animation_name in candidates:
		if animation_player.has_animation(animation_name) and current_model_animation != animation_name:
			current_model_animation = animation_name
			animation_player.play(animation_name, 0.12)
			return

func set_skin(character_id: String) -> void:
	if character_id not in ["arjun", "meera", "kabir", "neon", "storm", "monsoon"]:
		return
	selected_skin = character_id
	if is_instance_valid(cloth_material):
		match selected_skin:
			"meera": cloth_material.albedo_color = Color(0.12, 0.40, 0.39)
			"kabir": cloth_material.albedo_color = Color(0.20, 0.24, 0.31)
			"neon": cloth_material.albedo_color = Color(0.05, 0.92, 0.78)
			"storm": cloth_material.albedo_color = Color(0.32, 0.38, 0.72)
			"monsoon": cloth_material.albedo_color = Color(0.10, 0.48, 0.30)
			_: cloth_material.albedo_color = Color(0.10, 0.20, 0.25)
	if not is_instance_valid(outfit_material):
		return
	match selected_skin:
		"meera": outfit_material.albedo_color = Color(0.52, 0.20, 0.34)
		"kabir": outfit_material.albedo_color = Color(0.22, 0.31, 0.18)
		"neon": outfit_material.albedo_color = Color(0.05, 0.92, 0.78)
		"storm": outfit_material.albedo_color = Color(0.32, 0.38, 0.72)
		"monsoon": outfit_material.albedo_color = Color(0.10, 0.48, 0.30)
		_: outfit_material.albedo_color = Color(0.12, 0.34, 0.48)

func set_ability(ability_id: String) -> void:
	if ability_id in ["none", "high_jump", "long_slide", "coin_bonus"]:
		equipped_ability = ability_id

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

func _add_box(parent: Node3D, origin: Vector3, size: Vector3, material: StandardMaterial3D) -> void:
	var mesh := BoxMesh.new()
	mesh.size = size
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.position = origin
	node.material_override = material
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
	current_model_animation = ""
	_play_model_animation(run_animation_names)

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
		velocity.y = JUMP_SPEED + (1.8 if equipped_ability == "high_jump" else 0.0)
		jump_time = 0.52 if equipped_ability == "high_jump" else 0.42
		_play_model_animation(jump_animation_names)
		jump_started.emit()

func slide() -> void:
	if is_on_floor() and slide_time <= 0.0:
		slide_time = 1.0 if equipped_ability == "long_slide" else 0.72
		capsule_shape.height = 0.92
		collision_node.position.y = 0.46
		visual_root.scale.y = 0.62
		_play_model_animation(slide_animation_names)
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
	var was_on_floor := is_on_floor()
	if not was_on_floor:
		velocity.y -= GRAVITY * delta
	else:
		if velocity.y < 0.0:
			velocity.y = 0.0
		if velocity.y <= 0.0:
			jump_time = 0.0
	velocity.x = move_toward(velocity.x, 0.0, 30.0 * delta)
	var previous_x := position.x
	var target_x := LANE_POSITIONS[lane_index]
	position.x = move_toward(position.x, target_x, LANE_RESPONSE * delta)
	var lateral_velocity := (position.x - previous_x) / maxf(delta, 0.001)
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
	var is_grounded := is_on_floor()
	_update_cloth_secondary_motion(delta, lateral_velocity, is_grounded, not was_on_floor and is_grounded)
	if animation_player != null:
		if slide_time > 0.0:
			_play_model_animation(slide_animation_names)
		elif not is_grounded:
			_play_model_animation(jump_animation_names)
		elif not was_on_floor:
			_play_model_animation(land_animation_names)
		else:
			_play_model_animation(run_animation_names)
	var swing := sin(animation_clock * 12.0) * (0.55 if is_grounded else 0.12)
	if left_leg != null:
		left_leg.rotation.x = swing
		right_leg.rotation.x = -swing
		left_arm.rotation.x = -swing * 0.8
		right_arm.rotation.x = swing * 0.8
