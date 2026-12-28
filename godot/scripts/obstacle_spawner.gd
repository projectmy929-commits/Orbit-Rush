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
	if roll < 0.48:
		for coin_index in range(4):
			_spawn_item("coin", "none", lane, -42.0 - float(coin_index) * 2.1)
	elif roll < 0.76:
		_spawn_item("obstacle", "jump", lane, -44.0)
	else:
		_spawn_item("obstacle", "slide", lane, -44.0)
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
	var shape := SphereShape3D.new() if item_type == "coin" else BoxShape3D.new()
	if item_type == "coin":
		shape.radius = 0.52
		area.position.y = 0.95
	else:
		if obstacle_kind == "jump":
			shape.size = Vector3(1.7, 0.72, 0.75)
			area.position.y = 0.36
		else:
			shape.size = Vector3(1.9, 0.48, 0.72)
			area.position.y = 1.48
	collision.shape = shape
	area.add_child(collision)
	var visual := MeshInstance3D.new()
	if item_type == "coin":
		var coin_mesh := TorusMesh.new()
		coin_mesh.inner_radius = 0.25
		coin_mesh.outer_radius = 0.42
		visual.mesh = coin_mesh
		visual.rotation.x = deg_to_rad(90.0)
		visual.material_override = _material(Color(1.0, 0.72, 0.12), 0.25, 0.75)
	else:
		var box := BoxMesh.new()
		box.size = shape.size
		visual.mesh = box
		visual.material_override = _material(Color(0.82, 0.28, 0.12) if obstacle_kind == "jump" else Color(0.92, 0.68, 0.18))
	area.add_child(visual)
	area.body_entered.connect(_on_item_body_entered.bind(area))
	add_child(area)
	items.append(area)

func _on_item_body_entered(body: Node3D, item: Area3D) -> void:
	if not is_instance_valid(item) or not body.is_in_group("runner_player"):
		return
	item.set_deferred("monitoring", false)
	if str(item.get_meta("item_type")) == "coin":
		coin_collected.emit()
	else:
		var kind := str(item.get_meta("obstacle_kind"))
		if not body.can_clear_obstacle(kind):
			body.crash()
	item.queue_free()

func _material(color: Color, roughness := 0.72, metallic := 0.0) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = roughness
	material.metallic = metallic
	return material
