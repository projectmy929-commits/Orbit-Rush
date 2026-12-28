extends Node3D
class_name RunnerEnvironment

const SEGMENT_LENGTH := 40.0
const SEGMENT_COUNT := 7
var segments: Array[Node3D] = []
var rng := RandomNumberGenerator.new()
var world_environment: WorldEnvironment
var sky_material: Environment
var travelled := 0.0
var quality := 1

func _ready() -> void:
	rng.seed = 20261229
	_build_lighting()
	for index in range(SEGMENT_COUNT):
		var segment := _build_segment(index)
		segment.position.z = -10.0 - float(index) * SEGMENT_LENGTH
		add_child(segment)
		segments.append(segment)

func _build_lighting() -> void:
	var environment := Environment.new()
	environment.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	var sky_shader := ProceduralSkyMaterial.new()
	sky_shader.sky_top_color = Color(0.14, 0.32, 0.52)
	sky_shader.sky_horizon_color = Color(0.72, 0.79, 0.82)
	sky_shader.ground_bottom_color = Color(0.11, 0.12, 0.13)
	sky_shader.ground_horizon_color = Color(0.45, 0.48, 0.45)
	sky.sky_material = sky_shader
	environment.sky = sky
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	environment.ambient_light_energy = 0.65
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	world_environment = WorldEnvironment.new()
	world_environment.environment = environment
	add_child(world_environment)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-48.0, -28.0, 0.0)
	sun.light_energy = 1.35
	sun.shadow_enabled = true
	add_child(sun)
	sky_material = environment

func _build_segment(index: int) -> Node3D:
	var root := Node3D.new()
	root.name = "CitySegment_%02d" % index
	_add_box(root, Vector3(0, -0.16, 0), Vector3(10.0, 0.3, SEGMENT_LENGTH), _mat(Color(0.105, 0.115, 0.12), 0.94))
	var road_body := StaticBody3D.new()
	road_body.name = "RoadCollision"
	var road_shape := CollisionShape3D.new()
	var road_box := BoxShape3D.new()
	road_box.size = Vector3(10.0, 0.3, SEGMENT_LENGTH)
	road_shape.shape = road_box
	road_shape.position.y = -0.16
	road_body.add_child(road_shape)
	root.add_child(road_body)
	_add_box(root, Vector3(-5.65, -0.05, 0), Vector3(1.25, 0.22, SEGMENT_LENGTH), _mat(Color(0.52, 0.49, 0.42)))
	_add_box(root, Vector3(5.65, -0.05, 0), Vector3(1.25, 0.22, SEGMENT_LENGTH), _mat(Color(0.52, 0.49, 0.42)))
	for lane_mark in [-1.67, 1.67]:
		for dash in range(7):
			_add_box(root, Vector3(lane_mark, 0.012, -16.0 + float(dash) * 5.0), Vector3(0.075, 0.025, 2.2), _mat(Color(0.88, 0.83, 0.66)))
	for side: float in [-1.0, 1.0]:
		for building_index in range(3):
			var z := -14.0 + float(building_index) * 14.0 + rng.randf_range(-2.0, 2.0)
			var width := rng.randf_range(3.0, 5.2)
			var height := rng.randf_range(5.0, 12.0)
			var x := side * rng.randf_range(8.0, 10.5)
			var facade := Color(0.55, 0.42, 0.31).lerp(Color(0.69, 0.64, 0.53), rng.randf())
			_add_box(root, Vector3(x, height * 0.5 - 0.1, z), Vector3(width, height, 8.5), _mat(facade))
			for floor_index in range(1, int(height / 2.3)):
				for window_index in [-1, 1]:
					_add_box(root, Vector3(x + float(window_index) * width * 0.25, float(floor_index) * 2.2, z + 4.27), Vector3(0.62, 0.78, 0.045), _mat(Color(0.20, 0.34, 0.42)))
			_add_streetlight(root, side, z + 5.0)
			if building_index % 2 == 0:
				_add_tree(root, side * 6.8, z - 3.0)
	return root

func _add_streetlight(parent: Node3D, side: float, z: float) -> void:
	var pole_material := _mat(Color(0.20, 0.22, 0.22), 0.5)
	_add_box(parent, Vector3(side * 6.25, 2.25, z), Vector3(0.12, 4.5, 0.12), pole_material)
	_add_box(parent, Vector3(side * 5.9, 4.45, z), Vector3(0.75, 0.10, 0.12), pole_material)
	_add_box(parent, Vector3(side * 5.55, 4.35, z), Vector3(0.35, 0.14, 0.24), _mat(Color(0.95, 0.78, 0.46), 0.35))

func _add_tree(parent: Node3D, x: float, z: float) -> void:
	var trunk := CylinderMesh.new()
	trunk.top_radius = 0.13
	trunk.bottom_radius = 0.20
	trunk.height = 2.2
	var trunk_node := MeshInstance3D.new()
	trunk_node.mesh = trunk
	trunk_node.position = Vector3(x, 1.0, z)
	trunk_node.material_override = _mat(Color(0.30, 0.20, 0.13))
	parent.add_child(trunk_node)
	var crown := SphereMesh.new()
	crown.radius = 1.15
	crown.height = 2.1
	var crown_node := MeshInstance3D.new()
	crown_node.mesh = crown
	crown_node.position = Vector3(x, 2.5, z)
	crown_node.material_override = _mat(Color(0.17, 0.31, 0.18))
	parent.add_child(crown_node)

func _add_box(parent: Node3D, origin: Vector3, size: Vector3, material: StandardMaterial3D) -> void:
	var mesh := BoxMesh.new()
	mesh.size = size
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.position = origin
	node.material_override = material
	parent.add_child(node)

func _mat(color: Color, roughness := 0.82) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = roughness
	return material

func advance(delta: float, speed: float, distance: float) -> void:
	travelled = distance
	for segment in segments:
		segment.position.z += speed * delta
		if segment.position.z > 20.0:
			segment.position.z -= SEGMENT_LENGTH * SEGMENT_COUNT
	if is_instance_valid(sky_material):
		var stage := int(distance / 450.0) % 4
		var colors := [Color(0.14, 0.32, 0.52), Color(0.55, 0.27, 0.18), Color(0.035, 0.055, 0.12), Color(0.30, 0.42, 0.50)]
		var sky := sky_material.sky.sky_material as ProceduralSkyMaterial
		sky.sky_top_color = colors[stage]
		sky.sky_horizon_color = colors[stage].lerp(Color(0.82, 0.72, 0.56), 0.48)

func reset_world() -> void:
	travelled = 0.0
	for index in range(segments.size()):
		segments[index].position.z = -10.0 - float(index) * SEGMENT_LENGTH
