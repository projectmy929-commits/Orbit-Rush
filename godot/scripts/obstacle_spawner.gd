extends Node3D
class_name RunnerSpawner

signal coin_collected

const LANES: Array[float] = [-2.7, 0.0, 2.7]
var rng := RandomNumberGenerator.new()
var items: Array[Area3D] = []
var spawn_clock := 0.0
var run_speed := 10.5
var active := false
var elapsed := 0.0

func _ready() -> void:
	rng.randomize()

func set_active(value: bool) -> void:
	active = value

func reset_spawner() -> void:
	for item in items:
		if is_instance_valid(item):
			item.queue_free()
	items.clear()
	spawn_clock = 0.7
	elapsed = 0.0
	active = true

func advance(delta: float, speed: float) -> void:
	if not active:
		return
	run_speed = speed
	elapsed += delta
	spawn_clock -= delta
	if spawn_clock <= 0.0:
		_spawn_pattern()
		var difficulty := clampf((speed - 10.5) / 8.5, 0.0, 1.0)
		spawn_clock = maxf(0.62, 1.55 - difficulty * 0.78) + rng.randf_range(0.0, 0.28)
	for index in range(items.size() - 1, -1, -1):
		var item := items[index]
		if not is_instance_valid(item):
			items.remove_at(index)
			continue
		item.position.z += speed * delta
		if str(item.get_meta("obstacle_kind", "")) == "traffic":
			var phase := float(item.get_meta("move_phase", 0.0))
			var base_x := float(item.get_meta("base_x", item.position.x))
			item.position.x = base_x + sin(elapsed * 1.7 + phase) * 0.22
		if item.position.z > 12.0:
			item.queue_free()
			items.remove_at(index)

func _spawn_pattern() -> void:
	var lane := rng.randi_range(0, 2)
	var roll := rng.randf()
	var difficulty := clampf((run_speed - 10.5) / 8.5, 0.0, 1.0)
	if roll < 0.40:
		for coin_index in range(4):
			var coin_lane := clampi(lane + (1 if coin_index % 2 == 0 else -1), 0, 2)
			_spawn_item("coin", "none", coin_lane, -42.0 - float(coin_index) * 2.1)
	elif roll < 0.64:
		_spawn_item("obstacle", "jump", lane, -44.0)
	elif roll < 0.84:
		_spawn_item("obstacle", "slide", lane, -44.0)
		var safe_lane := (lane + rng.randi_range(1, 2)) % 3
		_spawn_item("coin", "none", safe_lane, -44.0)
	else:
		_spawn_item("obstacle", "traffic", lane, -48.0)
		var safe_lane := (lane + rng.randi_range(1, 2)) % 3
		_spawn_item("coin", "none", safe_lane, -44.0)
		if difficulty > 0.55 and rng.randf() < 0.28:
			var second_blocked := (lane + 1) % 3
			_spawn_item("obstacle", "jump", second_blocked, -44.0)

func _spawn_item(item_type: String, obstacle_kind: String, lane: int, z_position: float) -> void:
	var area := Area3D.new()
	area.name = "CoinPickup" if item_type == "coin" else "TrafficObstacle"
	area.position = Vector3(LANES[lane], 0.0, z_position)
	area.collision_layer = 2
	area.collision_mask = 1
	area.set_meta("item_type", item_type)
	area.set_meta("obstacle_kind", obstacle_kind)
	area.set_meta("base_x", LANES[lane])
	area.set_meta("move_phase", rng.randf_range(0.0, TAU))
	var collision := CollisionShape3D.new()
	var visual := MeshInstance3D.new()
	if item_type == "coin":
		var coin_shape := SphereShape3D.new()
		coin_shape.radius = 0.52
		collision.shape = coin_shape
		area.position.y = 0.95
		var coin_mesh := TorusMesh.new()
		coin_mesh.inner_radius = 0.25
		coin_mesh.outer_radius = 0.42
		visual.mesh = coin_mesh
		visual.rotation.x = deg_to_rad(90.0)
		visual.material_override = _material(Color(1.0, 0.72, 0.12), 0.25, 0.75)
	else:
		var obstacle_size := Vector3(1.7, 0.72, 0.75)
		if obstacle_kind == "jump":
			area.position.y = 0.36
		elif obstacle_kind == "slide":
			obstacle_size = Vector3(1.9, 0.48, 0.72)
			area.position.y = 1.48
		else:
			obstacle_size = Vector3(1.95, 1.35, 3.6)
			area.position.y = 0.68
		var box_shape := BoxShape3D.new()
		box_shape.size = obstacle_size
		collision.shape = box_shape
		var box := BoxMesh.new()
		box.size = obstacle_size
		visual.mesh = box
		visual.material_override = _material(Color(0.82, 0.28, 0.12) if obstacle_kind == "jump" else (Color(0.92, 0.68, 0.18) if obstacle_kind == "slide" else Color(0.16, 0.34, 0.48)))
		if obstacle_kind == "traffic":
			var cabin := MeshInstance3D.new()
			var cabin_mesh := BoxMesh.new()
			cabin_mesh.size = Vector3(1.45, 0.62, 1.55)
			cabin.mesh = cabin_mesh
			cabin.position = Vector3(0.0, 0.78, -0.15)
			cabin.material_override = _material(Color(0.12, 0.19, 0.24), 0.35)
			visual.add_child(cabin)
			for wheel_x in [-0.82, 0.82]:
				for wheel_z in [-1.12, 1.12]:
					var wheel := MeshInstance3D.new()
					var wheel_mesh := CylinderMesh.new()
					wheel_mesh.top_radius = 0.24
					wheel_mesh.bottom_radius = 0.24
					wheel_mesh.height = 0.16
					wheel.mesh = wheel_mesh
					wheel.position = Vector3(float(wheel_x), -0.48, float(wheel_z))
					wheel.rotation.z = PI * 0.5
					wheel.material_override = _material(Color(0.035, 0.04, 0.045), 0.92)
					visual.add_child(wheel)
			for headlight_x in [-0.58, 0.58]:
				var lamp := MeshInstance3D.new()
				var lamp_mesh := BoxMesh.new()
				lamp_mesh.size = Vector3(0.32, 0.18, 0.06)
				lamp.mesh = lamp_mesh
				lamp.position = Vector3(float(headlight_x), -0.12, -1.84)
				var lamp_material := _material(Color(1.0, 0.84, 0.48), 0.24, 0.0)
				lamp_material.emission_enabled = true
				lamp_material.emission = Color(1.0, 0.76, 0.38)
				lamp_material.emission_energy_multiplier = 1.5
				lamp.material_override = lamp_material
				visual.add_child(lamp)
	area.add_child(collision)
	area.add_child(visual)
	area.body_entered.connect(_on_item_body_entered.bind(area))
	add_child(area)
	items.append(area)

func _on_item_body_entered(body: Node3D, item: Area3D) -> void:
	var runner := body as RunnerPlayer
	if not is_instance_valid(item) or runner == null:
		return
	item.set_deferred("monitoring", false)
	if str(item.get_meta("item_type")) == "coin":
		coin_collected.emit()
	else:
		var kind := str(item.get_meta("obstacle_kind"))
		if not runner.can_clear_obstacle(kind):
			runner.crash()
	item.queue_free()

func _material(color: Color, roughness := 0.72, metallic := 0.0) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = roughness
	material.metallic = metallic
	return material
