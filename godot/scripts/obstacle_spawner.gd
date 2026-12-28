extends Node3D
class_name RunnerSpawner

signal coin_collected

const LANES: Array[float] = [-2.7, 0.0, 2.7]
var rng := RandomNumberGenerator.new()
var items: Array[Area3D] = []
var spawn_clock := 0.0
var run_speed := 10.5
var active := false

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
	active = true

func advance(delta: float, speed: float) -> void:
	if not active:
		return
	run_speed = speed
	spawn_clock -= delta
	if spawn_clock <= 0.0:
		_spawn_pattern()
		spawn_clock = maxf(0.72, 1.55 - (speed - 10.5) * 0.035) + rng.randf_range(0.0, 0.35)
	for index in range(items.size() - 1, -1, -1):
		var item := items[index]
		if not is_instance_valid(item):
			items.remove_at(index)
			continue
		item.position.z += speed * delta
		if item.position.z > 12.0:
			item.queue_free()
			items.remove_at(index)

func _spawn_pattern() -> void:
	var lane := rng.randi_range(0, 2)
	var roll := rng.randf()
	if roll < 0.42:
		for coin_index in range(4):
			_spawn_item("coin", "none", lane, -42.0 - float(coin_index) * 2.1)
	elif roll < 0.66:
		_spawn_item("obstacle", "jump", lane, -44.0)
	elif roll < 0.86:
		_spawn_item("obstacle", "slide", lane, -44.0)
		var safe_lane := (lane + rng.randi_range(1, 2)) % 3
		_spawn_item("coin", "none", safe_lane, -44.0)
	else:
		_spawn_item("obstacle", "traffic", lane, -48.0)
		var safe_lane := (lane + rng.randi_range(1, 2)) % 3
		_spawn_item("coin", "none", safe_lane, -44.0)

func _spawn_item(item_type: String, obstacle_kind: String, lane: int, z_position: float) -> void:
	var area := Area3D.new()
	area.name = "CoinPickup" if item_type == "coin" else "TrafficObstacle"
	area.position = Vector3(LANES[lane], 0.0, z_position)
	area.collision_layer = 2
	area.collision_mask = 1
	area.set_meta("item_type", item_type)
	area.set_meta("obstacle_kind", obstacle_kind)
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
