extends Node3D
class_name RunnerEnvironment

const SEGMENT_LENGTH := 40.0
const SEGMENT_COUNT := 7

var segments: Array[Node3D] = []
var rng := RandomNumberGenerator.new()
var world_environment: WorldEnvironment
var sky_environment: Environment
var sky_material: ProceduralSkyMaterial
var sun_light: DirectionalLight3D
var rain_particles: GPUParticles3D
var travelled := 0.0
var quality := "medium"
var current_stage := -1

# Shared materials keep the procedural city from allocating a new material for
# every window, lamp or rail. The generated maps are tiny and deterministic.
var metal_material: StandardMaterial3D
var metal_trim_material: StandardMaterial3D
var lamp_material: StandardMaterial3D
var window_materials: Array[StandardMaterial3D] = []
var sign_materials: Array[StandardMaterial3D] = []
var night_lights: Array[OmniLight3D] = []
var static_multimesh_batches := 0
var static_multimesh_instances := 0
var procedural_detail_batches := 0
var target_sky_top := Color(0.14, 0.32, 0.52)
var target_sky_horizon := Color(0.72, 0.79, 0.82)
var target_fog_color := Color(0.55, 0.65, 0.70)
var target_sun_color := Color(1.0, 0.91, 0.76)
var target_sun_energy := 1.35
var target_ambient_energy := 0.65
var stage_emission_level := 0.0

func _ready() -> void:
	rng.seed = 20261229
	_create_shared_materials()
	_build_lighting()
	_build_rain()
	for index in range(SEGMENT_COUNT):
		var segment := _build_segment(index)
		segment.position.z = -10.0 - float(index) * SEGMENT_LENGTH
		add_child(segment)
		segments.append(segment)
	_apply_stage(0)

func _process(delta: float) -> void:
	if sky_environment == null or sky_material == null or sun_light == null:
		return
	# Smoothly blend stage ambience instead of popping between palettes.
	var blend := clampf(delta * 1.15, 0.0, 1.0)
	sky_material.sky_top_color = sky_material.sky_top_color.lerp(target_sky_top, blend)
	sky_material.sky_horizon_color = sky_material.sky_horizon_color.lerp(target_sky_horizon, blend)
	sky_environment.fog_light_color = sky_environment.fog_light_color.lerp(target_fog_color, blend)
	sky_environment.ambient_light_energy = lerpf(sky_environment.ambient_light_energy, target_ambient_energy, blend)
	sun_light.light_color = sun_light.light_color.lerp(target_sun_color, blend)
	sun_light.light_energy = lerpf(sun_light.light_energy, target_sun_energy, blend)

func _create_shared_materials() -> void:
	var rough_image := Image.create(64, 64, false, Image.FORMAT_RGBA8)
	var normal_image := Image.create(64, 64, false, Image.FORMAT_RGBA8)
	for y in range(64):
		for x in range(64):
			var grain := float((x * 17 + y * 31 + (x * y) % 13) % 29) / 28.0
			var scratch := 0.20 if (x + y * 7) % 43 == 0 else 0.0
			var roughness_value := clampf(0.73 + grain * 0.22 - scratch, 0.25, 1.0)
			var nx := 0.5 + sin(float(x) * 0.48 + float(y) * 0.07) * 0.012
			var ny := 0.5 + cos(float(y) * 0.41 + float(x) * 0.09) * 0.012
			rough_image.set_pixel(x, y, Color(roughness_value, roughness_value, roughness_value, 1.0))
			normal_image.set_pixel(x, y, Color(nx, ny, 0.999, 1.0))
	var rough_texture := ImageTexture.create_from_image(rough_image)
	var normal_texture := ImageTexture.create_from_image(normal_image)

	metal_material = StandardMaterial3D.new()
	metal_material.albedo_color = Color(0.43, 0.48, 0.49)
	metal_material.metallic = 0.72
	metal_material.roughness = 0.62
	metal_material.roughness_texture = rough_texture
	metal_material.normal_enabled = true
	metal_material.normal_texture = normal_texture
	metal_material.normal_scale = 0.14

	metal_trim_material = metal_material.duplicate() as StandardMaterial3D
	metal_trim_material.albedo_color = Color(0.25, 0.29, 0.30)
	metal_trim_material.metallic = 0.64
	metal_trim_material.roughness = 0.70

	lamp_material = StandardMaterial3D.new()
	lamp_material.albedo_color = Color(0.95, 0.72, 0.38)
	lamp_material.roughness = 0.42
	lamp_material.emission_enabled = true
	lamp_material.emission = Color(1.0, 0.55, 0.22)
	lamp_material.emission_energy_multiplier = 0.0

	var window_specs: Array[Dictionary] = [
		{"albedo": Color(0.22, 0.30, 0.34), "emission": Color(1.0, 0.55, 0.25)},
		{"albedo": Color(0.19, 0.29, 0.36), "emission": Color(0.55, 0.76, 1.0)},
		{"albedo": Color(0.23, 0.31, 0.30), "emission": Color(0.72, 0.92, 0.75)}
	]
	for spec in window_specs:
		var window_material := StandardMaterial3D.new()
		window_material.albedo_color = spec["albedo"]
		window_material.roughness = 0.38
		window_material.metallic = 0.04
		window_material.emission_enabled = true
		window_material.emission = spec["emission"]
		window_material.emission_energy_multiplier = 0.0
		window_materials.append(window_material)

	var sign_specs: Array[Dictionary] = [
		{"albedo": Color(0.34, 0.12, 0.08), "emission": Color(1.0, 0.24, 0.09)},
		{"albedo": Color(0.08, 0.28, 0.22), "emission": Color(0.12, 1.0, 0.64)},
		{"albedo": Color(0.10, 0.18, 0.34), "emission": Color(0.20, 0.55, 1.0)}
	]
	for spec in sign_specs:
		var sign_material := StandardMaterial3D.new()
		sign_material.albedo_color = spec["albedo"]
		sign_material.roughness = 0.46
		sign_material.metallic = 0.12
		sign_material.emission_enabled = true
		sign_material.emission = spec["emission"]
		sign_material.emission_energy_multiplier = 0.0
		sign_materials.append(sign_material)

func _build_lighting() -> void:
	var environment := Environment.new()
	environment.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	sky_material = ProceduralSkyMaterial.new()
	sky_material.sky_top_color = Color(0.14, 0.32, 0.52)
	sky_material.sky_horizon_color = Color(0.72, 0.79, 0.82)
	sky_material.ground_bottom_color = Color(0.11, 0.12, 0.13)
	sky_material.ground_horizon_color = Color(0.45, 0.48, 0.45)
	sky.sky_material = sky_material
	environment.sky = sky
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	environment.ambient_light_energy = 0.65
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	environment.fog_enabled = true
	environment.fog_light_color = Color(0.55, 0.65, 0.70)
	environment.fog_density = 0.006
	environment.fog_sun_scatter = 0.10
	environment.glow_enabled = true
	environment.glow_intensity = 0.30
	environment.glow_bloom = 0.05
	world_environment = WorldEnvironment.new()
	world_environment.environment = environment
	add_child(world_environment)
	sun_light = DirectionalLight3D.new()
	sun_light.rotation_degrees = Vector3(-48.0, -28.0, 0.0)
	sun_light.light_energy = 1.35
	sun_light.light_color = Color(1.0, 0.91, 0.76)
	sun_light.shadow_enabled = true
	sun_light.directional_shadow_max_distance = 75.0
	add_child(sun_light)
	sky_environment = environment

func _build_rain() -> void:
	rain_particles = GPUParticles3D.new()
	rain_particles.name = "WeatherRain"
	rain_particles.amount = 160
	rain_particles.lifetime = 1.25
	rain_particles.emitting = false
	rain_particles.position = Vector3(0.0, 10.0, -12.0)
	rain_particles.visibility_aabb = AABB(Vector3(-7.0, -14.0, -28.0), Vector3(14.0, 28.0, 56.0))
	var process_material := ParticleProcessMaterial.new()
	process_material.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	process_material.emission_box_extents = Vector3(6.0, 0.2, 24.0)
	process_material.direction = Vector3(0.0, -1.0, 0.0)
	process_material.spread = 5.0
	process_material.initial_velocity_min = 15.0
	process_material.initial_velocity_max = 21.0
	process_material.gravity = Vector3(0.0, -8.0, 0.0)
	rain_particles.process_material = process_material
	var streak := QuadMesh.new()
	streak.size = Vector2(0.018, 0.48)
	var streak_material := StandardMaterial3D.new()
	streak_material.albedo_color = Color(0.55, 0.70, 0.82, 0.42)
	streak_material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	streak_material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	streak.material = streak_material
	rain_particles.draw_pass_1 = streak
	add_child(rain_particles)

func set_quality(preset: String) -> void:
	quality = preset if preset in ["low", "medium", "high"] else "medium"
	if sun_light != null:
		sun_light.shadow_enabled = quality != "low"
		sun_light.directional_shadow_max_distance = 42.0 if quality == "low" else (75.0 if quality == "medium" else 105.0)
	if sky_environment != null:
		sky_environment.glow_enabled = quality != "low"
		sky_environment.glow_intensity = 0.22 if quality == "medium" else (0.38 if quality == "high" else 0.0)
		sky_environment.glow_bloom = 0.04 if quality == "medium" else 0.06
	if rain_particles != null:
		rain_particles.amount = 80 if quality == "low" else (160 if quality == "medium" else 240)
		rain_particles.emitting = current_stage == 3 and quality != "low"
	_refresh_emission_levels()

func _build_segment(index: int) -> Node3D:
	var root := Node3D.new()
	root.name = "CitySegment_%02d" % index
	_add_box(root, Vector3(0, -0.16, 0), Vector3(10.0, 0.3, SEGMENT_LENGTH), _mat(Color(0.105, 0.115, 0.12), 0.72, 0.08))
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
	# Brushed-steel curb rails add restrained metallic highlights without
	# narrowing the collision road or changing the runner's lane geometry.
	var rail_instances: Array = []
	for side: float in [-1.0, 1.0]:
		rail_instances.append(Transform3D(Basis.from_scale(Vector3(0.075, 0.48, SEGMENT_LENGTH - 2.0)), Vector3(side * 6.15, 0.43, 0.0)))
	for lane_mark in [-1.67, 1.67]:
		for dash in range(7):
			_add_box(root, Vector3(lane_mark, 0.012, -16.0 + float(dash) * 5.0), Vector3(0.075, 0.025, 2.2), _mat(Color(0.88, 0.83, 0.66)))
	var window_instances: Array = [[], [], []]
	var sign_instances: Array = [[], [], []]
	var sign_frame_instances: Array = []
	var balcony_instances: Array = []
	var balcony_rail_instances: Array = []
	var balcony_post_instances: Array = []
	var roof_detail_instances: Array = []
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
					var variant: int = abs(index * 11 + building_index * 5 + floor_index * 3 + int(side)) % window_materials.size()
					var window_position := Vector3(x + float(window_index) * width * 0.25, float(floor_index) * 2.2, z + 4.27)
					window_instances[variant].append(Transform3D(Basis.from_scale(Vector3(0.62, 0.78, 0.045)), window_position))
			# A glowing sign fascia is deliberately material-only: the web edition
			# retains the existing Hindi-labelled canvases; native font shaping
			# stays untouched until a bundled Devanagari font is added.
			var sign_variant: int = abs(index + building_index * 2 + int(side)) % sign_materials.size()
			sign_frame_instances.append(Transform3D(Basis.from_scale(Vector3(width * 0.68, 0.58, 0.07)), Vector3(x, 1.70, z + 4.34)))
			sign_instances[sign_variant].append(Transform3D(Basis.from_scale(Vector3(width * 0.62, 0.46, 0.035)), Vector3(x, 1.70, z + 4.39)))
			# Seeded architectural details stay outside the 10 m collision road.
			var balcony_y := minf(height - 1.25, 2.65 + float((index + building_index) % 2) * 0.85)
			for balcony_side: float in [-1.0, 1.0]:
				var balcony_x := x + balcony_side * width * 0.29
				balcony_instances.append(Transform3D(Basis.from_scale(Vector3(width * 0.20, 0.12, 0.48)), Vector3(balcony_x, balcony_y, z + 4.48)))
				balcony_rail_instances.append(Transform3D(Basis.from_scale(Vector3(width * 0.20, 0.055, 0.055)), Vector3(balcony_x, balcony_y + 0.36, z + 4.72)))
				for post_index in range(3):
					var post_x := balcony_x + (float(post_index) - 1.0) * width * 0.075
					balcony_post_instances.append(Transform3D(Basis.from_scale(Vector3(0.045, 0.34, 0.045)), Vector3(post_x, balcony_y + 0.18, z + 4.72)))
			roof_detail_instances.append(Transform3D(Basis.from_scale(Vector3(0.95, 0.42, 1.05)), Vector3(x + side * 0.55, height + 0.18, z - 0.55)))
			_add_streetlight(root, side, z + 5.0, side > 0.0 and building_index == 1)
			if building_index % 2 == 0:
				_add_tree(root, side * 6.8, z - 3.0)
	# Batch repeated decorative city pieces by shared material. This keeps the
	# new rails, glazing and signboards to a small number of draw submissions.
	_add_box_instances(root, rail_instances, metal_material, "MetalRailBatch")
	for variant in range(window_materials.size()):
		_add_box_instances(root, window_instances[variant], window_materials[variant], "WindowBatch_%d" % variant)
	for variant in range(sign_materials.size()):
		_add_box_instances(root, sign_instances[variant], sign_materials[variant], "SignBatch_%d" % variant)
	_add_box_instances(root, sign_frame_instances, metal_trim_material, "SignFrameBatch")
	_add_box_instances(root, balcony_instances, metal_trim_material, "BalconySlabBatch")
	_add_box_instances(root, balcony_rail_instances, metal_material, "BalconyRailBatch")
	_add_box_instances(root, balcony_post_instances, metal_material, "BalconyPostBatch")
	_add_box_instances(root, roof_detail_instances, metal_trim_material, "RoofUtilityBatch")
	procedural_detail_batches += 4
	return root

func _add_box_instances(parent: Node3D, transforms: Array, material: StandardMaterial3D, node_name: String) -> void:
	if transforms.is_empty():
		return
	var multimesh := MultiMesh.new()
	multimesh.transform_format = MultiMesh.TRANSFORM_3D
	multimesh.mesh = BoxMesh.new()
	multimesh.instance_count = transforms.size()
	multimesh.custom_aabb = AABB(Vector3(-20.0, -2.0, -24.0), Vector3(40.0, 24.0, 48.0))
	for instance_index in range(transforms.size()):
		var transform: Transform3D = transforms[instance_index]
		multimesh.set_instance_transform(instance_index, transform)
	var instance := MultiMeshInstance3D.new()
	instance.name = node_name
	instance.multimesh = multimesh
	instance.material_override = material
	static_multimesh_batches += 1
	static_multimesh_instances += transforms.size()
	instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(instance)

func _add_streetlight(parent: Node3D, side: float, z: float, add_dynamic_light: bool = false) -> void:
	_add_box(parent, Vector3(side * 6.25, 2.25, z), Vector3(0.12, 4.5, 0.12), metal_material)
	_add_box(parent, Vector3(side * 5.9, 4.45, z), Vector3(0.75, 0.10, 0.12), metal_material)
	_add_box(parent, Vector3(side * 5.55, 4.35, z), Vector3(0.35, 0.14, 0.24), lamp_material)
	if add_dynamic_light:
		var light := OmniLight3D.new()
		light.name = "NightFillLight"
		light.position = Vector3(side * 5.55, 4.25, z)
		light.light_color = Color(1.0, 0.63, 0.32)
		light.light_energy = 1.15
		light.omni_range = 9.0
		light.shadow_enabled = false
		light.visible = false
		parent.add_child(light)
		night_lights.append(light)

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

func _mat(color: Color, roughness := 0.82, metallic := 0.0) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = roughness
	material.metallic = metallic
	return material

func _apply_stage(stage: int) -> void:
	var sky_tops: Array[Color] = [
		Color(0.14, 0.32, 0.52),
		Color(0.42, 0.20, 0.15),
		Color(0.025, 0.040, 0.095),
		Color(0.055, 0.085, 0.14)
	]
	var sky_horizons: Array[Color] = [
		Color(0.72, 0.79, 0.82),
		Color(0.83, 0.48, 0.30),
		Color(0.10, 0.13, 0.22),
		Color(0.18, 0.24, 0.31)
	]
	var fog_colors: Array[Color] = [
		Color(0.55, 0.65, 0.70),
		Color(0.48, 0.31, 0.27),
		Color(0.10, 0.13, 0.20),
		Color(0.20, 0.27, 0.34)
	]
	var sun_colors: Array[Color] = [
		Color(1.0, 0.91, 0.76),
		Color(1.0, 0.53, 0.30),
		Color(0.40, 0.53, 0.82),
		Color(0.48, 0.61, 0.78)
	]
	var sun_energies: Array[float] = [1.35, 0.92, 0.18, 0.26]
	var ambient_energies: Array[float] = [0.65, 0.48, 0.25, 0.34]
	var emission_levels: Array[float] = [0.0, 0.22, 0.90, 0.84]
	var stage_index := clampi(stage, 0, 3)
	target_sky_top = sky_tops[stage_index]
	target_sky_horizon = sky_horizons[stage_index]
	target_fog_color = fog_colors[stage_index]
	target_sun_color = sun_colors[stage_index]
	target_sun_energy = sun_energies[stage_index]
	target_ambient_energy = ambient_energies[stage_index]
	stage_emission_level = emission_levels[stage_index]
	current_stage = stage_index
	_refresh_emission_levels()
	for light in night_lights:
		light.visible = stage_index >= 2
	if rain_particles != null:
		rain_particles.emitting = stage_index == 3 and quality != "low"

func _refresh_emission_levels() -> void:
	var quality_scale := 0.78 if quality == "low" else (1.0 if quality == "medium" else 1.12)
	var intensity := stage_emission_level * quality_scale
	for material in window_materials:
		material.emission_energy_multiplier = intensity * 0.92
	for material in sign_materials:
		material.emission_energy_multiplier = intensity * 1.05
	if lamp_material != null:
		lamp_material.emission_energy_multiplier = intensity * 1.10

func _count_visible_night_lights() -> int:
	var count := 0
	for light in night_lights:
		if light.visible:
			count += 1
	return count

func get_graphics_diagnostics() -> Dictionary:
	return {
		"metallic": metal_material.metallic if metal_material != null else 0.0,
		"roughnessMap": metal_material.roughness_texture != null if metal_material != null else false,
		"normalMap": metal_material.normal_texture != null if metal_material != null else false,
		"windowVariants": window_materials.size(),
		"signVariants": sign_materials.size(),
		"nightLightCount": night_lights.size(),
		"batchedCityMeshes": static_multimesh_batches,
		"batchedCityInstances": static_multimesh_instances,
		"proceduralDetailBatches": procedural_detail_batches,
		"nightLightVisibleCount": _count_visible_night_lights(),
		"windowEmission": window_materials[0].emission_energy_multiplier if not window_materials.is_empty() else 0.0,
		"signEmission": sign_materials[0].emission_energy_multiplier if not sign_materials.is_empty() else 0.0,
		"glowEnabled": sky_environment.glow_enabled if sky_environment != null else false,
		"stage": current_stage
	}

func advance(delta: float, speed: float, distance: float) -> void:
	travelled = distance
	for segment in segments:
		segment.position.z += speed * delta
		if segment.position.z > 20.0:
			segment.position.z -= SEGMENT_LENGTH * SEGMENT_COUNT
	var stage := int(distance / 450.0) % 4
	if stage != current_stage:
		_apply_stage(stage)

func reset_world() -> void:
	travelled = 0.0
	current_stage = -1
	if rain_particles != null:
		rain_particles.emitting = false
	for light in night_lights:
		light.visible = false
	for index in range(segments.size()):
		segments[index].position.z = -10.0 - float(index) * SEGMENT_LENGTH
