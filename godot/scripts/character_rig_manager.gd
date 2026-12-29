extends Node
class_name RunnerCharacterRig

const MODEL_PATHS := {
	"arjun": "res://models/runtime/arjun.glb",
	"meera": "res://models/runtime/meera.glb",
	"kabir": "res://models/runtime/kabir.glb",
	"goon-1": "res://models/runtime/goon-1.glb",
	"goon-2": "res://models/runtime/goon-2.glb",
	"goon-3": "res://models/runtime/goon-3.glb",
	"bike-rider": "res://models/runtime/bike-rider.glb",
	"boss-bhura": "res://models/runtime/boss-bhura.glb"
}
const MALE_ANIMATIONS := "res://models/runtime/animations/rocketbox-anims-male.glb"
const FEMALE_ANIMATIONS := "res://models/runtime/animations/rocketbox-anims-female.glb"
const REQUIRED_BONES := [
	"Bip01 Pelvis", "Bip01 Spine", "Bip01 Spine1", "Bip01 Spine2",
	"Bip01 Neck", "Bip01 Head", "Bip01 MJaw",
	"Bip01 L Clavicle", "Bip01 L UpperArm", "Bip01 L Forearm", "Bip01 L Hand",
	"Bip01 R Clavicle", "Bip01 R UpperArm", "Bip01 R Forearm", "Bip01 R Hand",
	"Bip01 L Thigh", "Bip01 L Calf", "Bip01 L Foot", "Bip01 L Toe0",
	"Bip01 R Thigh", "Bip01 R Calf", "Bip01 R Foot", "Bip01 R Toe0",
	"Bip01 L Finger0", "Bip01 R Finger0"
]
const BONE_PARENT_RULES := [
	["Bip01 Spine", "Bip01 Pelvis"], ["Bip01 Spine1", "Bip01 Spine"],
	["Bip01 Spine2", "Bip01 Spine1"], ["Bip01 Neck", "Bip01 Spine2"],
	["Bip01 Head", "Bip01 Neck"], ["Bip01 MJaw", "Bip01 Head"],
	["Bip01 L Clavicle", "Bip01 Neck"], ["Bip01 L UpperArm", "Bip01 L Clavicle"],
	["Bip01 L Forearm", "Bip01 L UpperArm"], ["Bip01 L Hand", "Bip01 L Forearm"],
	["Bip01 R Clavicle", "Bip01 Neck"], ["Bip01 R UpperArm", "Bip01 R Clavicle"],
	["Bip01 R Forearm", "Bip01 R UpperArm"], ["Bip01 R Hand", "Bip01 R Forearm"],
	["Bip01 L Thigh", "Bip01 Spine"], ["Bip01 L Calf", "Bip01 L Thigh"],
	["Bip01 L Foot", "Bip01 L Calf"], ["Bip01 L Toe0", "Bip01 L Foot"],
	["Bip01 R Thigh", "Bip01 Spine"], ["Bip01 R Calf", "Bip01 R Thigh"],
	["Bip01 R Foot", "Bip01 R Calf"], ["Bip01 R Toe0", "Bip01 R Foot"],
	["Bip01 L Finger0", "Bip01 L Hand"], ["Bip01 R Finger0", "Bip01 R Hand"]
]
const FACE_TARGETS := [
	"AK_09_EyeBlinkLeft", "AK_10_EyeBlinkRight",
	"AK_11_EyeLookDownLeft", "AK_12_EyeLookDownRight",
	"AK_25_JawOpen", "AK_44_MouthSmileLeft", "AK_45_MouthSmileRight"
]
const FACE_BONES := ["Bip01 MJaw", "Bip01 LEye", "Bip01 REye"]
const STATE_NAMES := [
	"idle", "walk", "run", "sprint", "jump", "fall", "land", "slide",
	"turn_left", "turn_right", "stumble", "recovery", "victory", "defeat"
]

var model_instance: Node3D
var skeleton: Skeleton3D
var animation_player: AnimationPlayer
var animation_tree: AnimationTree
var state_playback: AnimationNodeStateMachinePlayback
var cloth_attachment: BoneAttachment3D
var cloth_pivots: Array[Node3D] = []
var cloth_angles: Array[float] = []
var cloth_angular_velocities: Array[float] = []
var cloth_material: StandardMaterial3D
var face_meshes: Array[Dictionary] = []
var selected_character := ""
var current_state := ""
var quality := "medium"
var run_speed_factor := 1.0
var face_clock := 1.73
var face_update_accumulator := 0.0
var face_update_interval := 0.05
var native_clip_count := 0
var procedural_state_names: Array[String] = []
var max_cloth_angle := 0.0
var skinned_mesh_count := 0
var blend_shape_count := 0
var blend_shape_meshes: Array[Dictionary] = []
var rig_errors: Array[String] = []
var hierarchy_errors: Array[String] = []

func configure(parent: Node3D, character_id: String, quality_preset := "medium") -> bool:
	quality = quality_preset if quality_preset in ["low", "medium", "high"] else "medium"
	return select_character(parent, character_id)

func select_character(parent: Node3D, character_id: String) -> bool:
	var key := character_id if MODEL_PATHS.has(character_id) else "arjun"
	if selected_character == key and is_instance_valid(model_instance) and is_instance_valid(animation_tree):
		return true
	_clear_character()
	if not ResourceLoader.exists(MODEL_PATHS[key]):
		rig_errors.append("Missing imported GLB resource: " + MODEL_PATHS[key])
		return false
	var packed := load(MODEL_PATHS[key]) as PackedScene
	if packed == null:
		rig_errors.append("GLB did not import as a PackedScene: " + MODEL_PATHS[key])
		return false
	model_instance = packed.instantiate() as Node3D
	if model_instance == null:
		rig_errors.append("Imported character root is not Node3D: " + key)
		return false
	model_instance.name = "Rigged_" + key.replace("-", "_")
	parent.add_child(model_instance)
	skeleton = _find_skeleton(model_instance)
	if skeleton == null or skeleton.get_bone_count() < 80:
		rig_errors.append(key + " does not contain the expected 80-joint Skeleton3D.")
		_clear_character()
		return false
	_collect_skin_and_face_meshes(model_instance)
	if skinned_mesh_count == 0:
		rig_errors.append(key + " has no skinned MeshInstance3D.")
		_clear_character()
		return false
	var missing_bones: Array[String] = []
	for bone_name in REQUIRED_BONES:
		if skeleton.find_bone(bone_name) < 0:
			missing_bones.append(bone_name)
	if not missing_bones.is_empty():
		rig_errors.append(key + " rig is missing required bones: " + ", ".join(missing_bones))
		_clear_character()
		return false
	if not _validate_bone_hierarchy():
		rig_errors.append(key + " has disconnected or incorrectly parented humanoid joints: " + "; ".join(hierarchy_errors))
		_clear_character()
		return false
	if not _build_animation_tree(key):
		rig_errors.append(key + " could not bind the shared humanoid animation library.")
		_clear_character()
		return false
	_build_rig_cloth()
	selected_character = key
	current_state = "run"
	set_quality(quality)
	_apply_face_pose(0.0)
	state_playback.start("run")
	return true

func _clear_character() -> void:
	if is_instance_valid(animation_tree):
		animation_tree.active = false
		animation_tree.queue_free()
	if is_instance_valid(model_instance):
		model_instance.queue_free()
	model_instance = null
	skeleton = null
	animation_player = null
	animation_tree = null
	state_playback = null
	cloth_attachment = null
	cloth_pivots.clear()
	cloth_angles.clear()
	cloth_angular_velocities.clear()
	cloth_material = null
	face_meshes.clear()
	blend_shape_count = 0
	skinned_mesh_count = 0
	native_clip_count = 0
	procedural_state_names.clear()
	current_state = ""
	selected_character = ""

func _validate_bone_hierarchy() -> bool:
	hierarchy_errors.clear()
	for relation in BONE_PARENT_RULES:
		var child_index: int = skeleton.find_bone(relation[0])
		var parent_index: int = skeleton.find_bone(relation[1])
		if child_index < 0 or parent_index < 0:
			hierarchy_errors.append("Missing hierarchy joint " + relation[0] + " or " + relation[1])
			continue
		var cursor: int = skeleton.get_bone_parent(child_index)
		var connected_to_expected_ancestor := false
		while cursor >= 0:
			if cursor == parent_index:
				connected_to_expected_ancestor = true
				break
			cursor = skeleton.get_bone_parent(cursor)
		if not connected_to_expected_ancestor:
			var actual_parent_index: int = skeleton.get_bone_parent(child_index)
			var actual_parent_name := "<root>" if actual_parent_index < 0 else skeleton.get_bone_name(actual_parent_index)
			hierarchy_errors.append(relation[0] + " expected ancestor " + relation[1] + " but found parent " + actual_parent_name)
	return hierarchy_errors.is_empty()

func _find_skeleton(root: Node) -> Skeleton3D:
	if root is Skeleton3D:
		return root as Skeleton3D
	for child in root.get_children():
		var found := _find_skeleton(child)
		if found != null:
			return found
	return null

func _find_animation_player(root: Node) -> AnimationPlayer:
	if root is AnimationPlayer:
		return root as AnimationPlayer
	for child in root.get_children():
		var found := _find_animation_player(child)
		if found != null:
			return found
	return null

func _collect_skin_and_face_meshes(root: Node) -> void:
	skinned_mesh_count = 0
	blend_shape_count = 0
	blend_shape_meshes.clear()
	face_meshes.clear()
	if root is MeshInstance3D:
		_inspect_mesh_instance(root as MeshInstance3D)
	for child in root.get_children():
		_collect_skin_and_face_meshes(child)

func _inspect_mesh_instance(instance: MeshInstance3D) -> void:
	if instance.mesh == null:
		return
	if instance.skin != null:
		skinned_mesh_count += 1
	var shape_count: int = instance.mesh.get_blend_shape_count()
	if shape_count <= 0:
		return
	blend_shape_count += shape_count
	var target_names: Array[String] = []
	for shape_index in range(shape_count):
		target_names.append(instance.mesh.get_blend_shape_name(shape_index))
	blend_shape_meshes.append({"mesh": instance.name, "count": shape_count, "targets": target_names})
	var indices := {}
	for target_name in FACE_TARGETS:
		var index := instance.find_blend_shape_by_name(target_name)
		if index >= 0:
			indices[target_name] = index
	if not indices.is_empty():
		face_meshes.append({"mesh": instance, "indices": indices})

func _build_animation_tree(character_key: String) -> bool:
	var is_female := character_key == "meera"
	var pack_path := FEMALE_ANIMATIONS if is_female else MALE_ANIMATIONS
	if not ResourceLoader.exists(pack_path):
		return false
	var pack_scene := load(pack_path) as PackedScene
	if pack_scene == null:
		return false
	var pack_root := pack_scene.instantiate()
	var source_player := _find_animation_player(pack_root)
	if source_player == null:
		pack_root.free()
		return false
	animation_player = AnimationPlayer.new()
	animation_player.name = "RigAnimationPlayer"
	animation_player.root_node = NodePath("..")
	model_instance.add_child(animation_player)
	var library := AnimationLibrary.new()
	var source_names := source_player.get_animation_list()
	for source_name in source_names:
		var source_animation := source_player.get_animation(source_name)
		if source_animation == null:
			continue
		var source_name_text := String(source_name)
		var canonical := source_name_text.substr(source_name_text.rfind("/") + 1).to_lower()
		if library.has_animation(canonical):
			continue
		var copied := source_animation.duplicate(true) as Animation
		if copied == null:
			continue
		_retarget_animation_tracks(copied)
		if canonical in ["idle", "idle_breathe", "idle_look_around", "walk", "stroll", "walk_start", "walk_stop"]:
			copied.loop_mode = Animation.LOOP_LINEAR
		library.add_animation(canonical, copied)
	native_clip_count = library.get_animation_list().size()
	pack_root.free()
	if native_clip_count < 20:
		return false
	var walk_clip: Animation = library.get_animation("walk") if library.has_animation("walk") else null
	var stroll_clip: Animation = library.get_animation("stroll") if library.has_animation("stroll") else walk_clip
	if walk_clip == null or library.get_animation("idle") == null:
		return false
	library.add_animation("run", _scaled_animation(walk_clip, 1.28, true))
	library.add_animation("sprint", _scaled_animation(walk_clip, 1.55, true))
	if not library.has_animation("walk_cycle"):
		library.add_animation("walk_cycle", _scaled_animation(stroll_clip, 1.0, true))
	# Expose the source pack's real articulated quarter-turn clips under gameplay state names.
	if library.has_animation("turn_left_90"):
		library.add_animation("turn_left", _scaled_animation(library.get_animation("turn_left_90"), 1.0, false))
	if library.has_animation("turn_right_90"):
		library.add_animation("turn_right", _scaled_animation(library.get_animation("turn_right_90"), 1.0, false))
	_add_procedural_animations(library)
	if animation_player.has_animation_library("orbit"):
		animation_player.remove_animation_library("orbit")
	animation_player.add_animation_library("orbit", library)
	var machine := AnimationNodeStateMachine.new()
	var usable_states: Array[String] = []
	for state_name in STATE_NAMES:
		if not library.has_animation(state_name):
			continue
		var node := AnimationNodeAnimation.new()
		node.animation = "orbit/" + state_name
		machine.add_node(state_name, node, Vector2(float(usable_states.size() % 4) * 220.0, float(usable_states.size() / 4) * 120.0))
		usable_states.append(state_name)
	if not usable_states.has("run") or not usable_states.has("jump") or not usable_states.has("slide"):
		return false
	for source_state in usable_states:
		for target_state in usable_states:
			if source_state == target_state:
				continue
			var transition := AnimationNodeStateMachineTransition.new()
			transition.xfade_time = 0.14
			machine.add_transition(source_state, target_state, transition)
	animation_tree = AnimationTree.new()
	animation_tree.name = "RigAnimationTree"
	animation_tree.tree_root = machine
	animation_tree.anim_player = NodePath("../RigAnimationPlayer")
	animation_tree.root_node = NodePath("..")
	model_instance.add_child(animation_tree)
	animation_tree.active = true
	state_playback = animation_tree.get("parameters/playback") as AnimationNodeStateMachinePlayback
	return state_playback != null

func _retarget_animation_tracks(animation: Animation) -> void:
	var skeleton_path := model_instance.get_path_to(skeleton)
	for track_index in range(animation.get_track_count()):
		var source_path: NodePath = animation.track_get_path(track_index)
		var bone_name := ""
		# Rocketbox clips target a nested GLTF node path (Bip01/.../BoneName)
		# with the animated property stored separately as a subname. The final
		# node name, not the property subname, is the Skeleton3D bone identifier.
		if source_path.get_name_count() > 0:
			bone_name = source_path.get_name(source_path.get_name_count() - 1)
		if bone_name.is_empty() or skeleton.find_bone(bone_name) < 0:
			animation.track_set_enabled(track_index, false)
			continue
		animation.track_set_path(track_index, NodePath(str(skeleton_path) + ":" + bone_name))
		if bone_name == "Bip01 Pelvis" and animation.track_get_type(track_index) == Animation.TYPE_POSITION_3D and animation.track_get_key_count(track_index) > 1:
			var first_value: Vector3 = animation.track_get_key_value(track_index, 0)
			for key_index in range(animation.track_get_key_count(track_index)):
				var value: Vector3 = animation.track_get_key_value(track_index, key_index)
				value.x = first_value.x
				value.z = first_value.z
				animation.track_set_key_value(track_index, key_index, value)

func _scaled_animation(source: Animation, factor: float, looping: bool) -> Animation:
	var animation := source.duplicate(true) as Animation
	if animation == null:
		return Animation.new()
	var safe_factor := maxf(factor, 0.1)
	for track_index in range(animation.get_track_count()):
		for key_index in range(animation.track_get_key_count(track_index)):
			animation.track_set_key_time(track_index, key_index, animation.track_get_key_time(track_index, key_index) / safe_factor)
	animation.length = maxf(0.02, source.length / safe_factor)
	animation.loop_mode = Animation.LOOP_LINEAR if looping else Animation.LOOP_NONE
	return animation

func _add_procedural_animations(library: AnimationLibrary) -> void:
	var poses := {
		"jump": {
			"Bip01 L Thigh": [0.0, -0.20, -0.42, 0.0],
			"Bip01 R Thigh": [0.0, -0.20, -0.42, 0.0],
			"Bip01 L Calf": [0.0, 0.24, 0.32, 0.0],
			"Bip01 R Calf": [0.0, 0.24, 0.32, 0.0],
			"Bip01 L UpperArm": [0.0, -0.22, -0.44, 0.0],
			"Bip01 R UpperArm": [0.0, -0.22, -0.44, 0.0]
		},
		"fall": {
			"Bip01 Spine": [0.0, 0.18, 0.46, 0.46],
			"Bip01 Spine1": [0.0, 0.12, 0.28, 0.28],
			"Bip01 L UpperArm": [0.0, -0.30, -0.72, -0.72],
			"Bip01 R UpperArm": [0.0, -0.30, -0.72, -0.72]
		},
		"land": {
			"Bip01 Spine": [0.0, 0.10, 0.22, 0.0],
			"Bip01 L Thigh": [0.0, 0.18, 0.30, 0.0],
			"Bip01 R Thigh": [0.0, 0.18, 0.30, 0.0],
			"Bip01 L Calf": [0.0, -0.42, -0.52, 0.0],
			"Bip01 R Calf": [0.0, -0.42, -0.52, 0.0]
		},
		"slide": {
			"Bip01 Spine": [0.0, 0.18, 0.34, 0.0],
			"Bip01 Spine1": [0.0, 0.18, 0.34, 0.0],
			"Bip01 L Thigh": [0.0, 0.28, 0.52, 0.05],
			"Bip01 R Thigh": [0.0, 0.28, 0.52, 0.05],
			"Bip01 L Calf": [0.0, -0.42, -0.78, 0.0],
			"Bip01 R Calf": [0.0, -0.42, -0.78, 0.0]
		},
		"stumble": {
			"Bip01 Spine": [0.0, 0.16, 0.34, 0.04],
			"Bip01 L UpperArm": [0.0, -0.42, -0.72, 0.0],
			"Bip01 R UpperArm": [0.0, -0.42, -0.72, 0.0],
			"Bip01 L Thigh": [0.0, 0.12, 0.20, 0.0],
			"Bip01 R Thigh": [0.0, -0.12, -0.20, 0.0]
		},
		"recovery": {
			"Bip01 Spine": [0.58, 0.34, 0.12, 0.0],
			"Bip01 L UpperArm": [-0.60, -0.35, -0.10, 0.0],
			"Bip01 R UpperArm": [-0.60, -0.35, -0.10, 0.0],
			"Bip01 L Thigh": [0.12, 0.08, 0.02, 0.0],
			"Bip01 R Thigh": [0.12, 0.08, 0.02, 0.0]
		},
		"victory": {
			"Bip01 Spine": [0.0, -0.08, -0.18, -0.08],
			"Bip01 L UpperArm": [0.0, -0.68, -1.05, -0.82],
			"Bip01 R UpperArm": [0.0, -0.68, -1.05, -0.82],
			"Bip01 L Forearm": [0.0, -0.12, -0.28, -0.16],
			"Bip01 R Forearm": [0.0, -0.12, -0.28, -0.16]
		},
		"defeat": {
			"Bip01 Spine": [0.0, 0.28, 0.62, 0.74],
			"Bip01 Spine1": [0.0, 0.18, 0.42, 0.52],
			"Bip01 L UpperArm": [0.0, -0.32, -0.58, -0.68],
			"Bip01 R UpperArm": [0.0, -0.32, -0.58, -0.68],
			"Bip01 L Thigh": [0.0, 0.16, 0.28, 0.32],
			"Bip01 R Thigh": [0.0, 0.16, 0.28, 0.32]
		}
	}
	var procedural_times := [0.0, 0.18, 0.42, 0.72]
	for state_name in poses.keys():
		var animation := Animation.new()
		animation.length = 0.72
		animation.loop_mode = Animation.LOOP_NONE
		for bone_name in poses[state_name].keys():
			var bone_index := skeleton.find_bone(bone_name)
			if bone_index < 0:
				continue
			var base_rotation := skeleton.get_bone_rest(bone_index).basis.get_rotation_quaternion()
			var track := animation.add_track(Animation.TYPE_ROTATION_3D)
			animation.track_set_path(track, NodePath(str(model_instance.get_path_to(skeleton)) + ":" + bone_name))
			var angles: Array = poses[state_name][bone_name]
			for key_index in range(mini(angles.size(), procedural_times.size())):
				var rotation := base_rotation * Quaternion(Vector3.RIGHT, float(angles[key_index]))
				animation.track_insert_key(track, procedural_times[key_index], rotation)
		if animation.get_track_count() > 0:
			library.add_animation(state_name, animation)
			procedural_state_names.append(state_name)
	if library.has_animation("fall"):
		var fall_clip := library.get_animation("fall")
		fall_clip.loop_mode = Animation.LOOP_LINEAR
	if library.has_animation("slide"):
		var slide_clip := library.get_animation("slide")
		slide_clip.loop_mode = Animation.LOOP_LINEAR

func _build_rig_cloth() -> void:
	var pelvis_index := skeleton.find_bone("Bip01 Pelvis")
	if pelvis_index < 0:
		return
	cloth_attachment = BoneAttachment3D.new()
	cloth_attachment.name = "RigClothAttachment"
	cloth_attachment.bone_name = "Bip01 Pelvis"
	skeleton.add_child(cloth_attachment)
	cloth_attachment.position = Vector3(0.0, -0.10, -0.16)
	cloth_material = StandardMaterial3D.new()
	cloth_material.albedo_color = Color(0.10, 0.20, 0.25)
	cloth_material.roughness = 0.93
	cloth_material.metallic = 0.0
	cloth_material.cull_mode = BaseMaterial3D.CULL_DISABLED
	var fabric_normal := Image.create(32, 32, false, Image.FORMAT_RGBA8)
	var fabric_roughness := Image.create(32, 32, false, Image.FORMAT_RGBA8)
	for y in range(32):
		for x in range(32):
			fabric_normal.set_pixel(x, y, Color(0.5 + sin(float(x) * 1.4) * 0.012, 0.5 + cos(float(y) * 1.3) * 0.012, 0.999, 1.0))
			var roughness_value := 0.88 + float((x * 7 + y * 11) % 9) * 0.012
			fabric_roughness.set_pixel(x, y, Color(roughness_value, roughness_value, roughness_value, 1.0))
	cloth_material.normal_enabled = true
	cloth_material.normal_texture = ImageTexture.create_from_image(fabric_normal)
	cloth_material.normal_scale = 0.10
	cloth_material.roughness_texture = ImageTexture.create_from_image(fabric_roughness)
	var parent: Node3D = cloth_attachment
	for index in range(3):
		var pivot := Node3D.new()
		pivot.name = "SkinnedFabricSpring_%d" % index
		if index > 0:
			pivot.position.y = -0.15
		parent.add_child(pivot)
		var fabric_mesh := BoxMesh.new()
		fabric_mesh.size = Vector3(0.32, 0.18, 0.025)
		var fabric := MeshInstance3D.new()
		fabric.name = "SkinnedFabricPanel_%d" % index
		fabric.mesh = fabric_mesh
		fabric.position.y = -0.09
		fabric.material_override = cloth_material
		fabric.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		pivot.add_child(fabric)
		cloth_pivots.append(pivot)
		cloth_angles.append(0.0)
		cloth_angular_velocities.append(0.0)
		parent = pivot

func set_animation(state_name: String) -> bool:
	if state_playback == null or not STATE_NAMES.has(state_name):
		return false
	if current_state == state_name:
		return true
	if not animation_tree.active:
		animation_tree.active = true
	state_playback.travel(state_name)
	current_state = state_name
	return true

func set_run_speed(speed: float) -> void:
	run_speed_factor = clampf(speed / 10.5, 0.9, 1.28)
	if is_instance_valid(animation_player):
		animation_player.speed_scale = run_speed_factor

func update_motion(delta: float, lateral_velocity: float, vertical_velocity: float, grounded: bool, sliding: bool, just_landed: bool) -> void:
	if cloth_pivots.is_empty():
		return
	var active_segments := 2 if quality == "low" else 3
	var wind := sin(face_clock * 1.65) * (0.055 if quality == "low" else 0.085)
	var turn_force := clampf(-lateral_velocity * 0.035, -0.24, 0.24)
	var vertical_force := clampf(vertical_velocity * 0.018, -0.18, 0.18)
	for index in range(cloth_pivots.size()):
		var target := wind + turn_force + vertical_force
		target += sin(face_clock * 12.0 + float(index) * 0.72) * (0.035 if grounded else 0.11)
		if sliding:
			target -= 0.08
		if just_landed:
			cloth_angular_velocities[index] -= 0.55 / float(index + 1)
		if index < active_segments:
			var stiffness := 19.0 if quality == "low" else (24.0 if quality == "medium" else 30.0)
			var damping := 7.5 if quality != "high" else 8.8
			var acceleration := (target - cloth_angles[index]) * stiffness - cloth_angular_velocities[index] * damping
			cloth_angular_velocities[index] += acceleration * delta
			cloth_angles[index] += cloth_angular_velocities[index] * delta
			cloth_angles[index] = clampf(cloth_angles[index], -0.48, 0.48)
		else:
			cloth_angles[index] = move_toward(cloth_angles[index], 0.0, delta * 2.0)
			cloth_angular_velocities[index] = 0.0
		cloth_pivots[index].rotation.x = cloth_angles[index]
		max_cloth_angle = maxf(max_cloth_angle, absf(cloth_angles[index]))

func set_quality(preset: String) -> void:
	quality = preset if preset in ["low", "medium", "high"] else "medium"
	face_update_interval = 0.12 if quality == "low" else (0.05 if quality == "medium" else 0.016)
	if is_instance_valid(model_instance):
		var shadow_mode := GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if quality == "low" else GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		_set_shadow_mode(model_instance, shadow_mode)

func _set_shadow_mode(node: Node, mode: int) -> void:
	if node is GeometryInstance3D:
		(node as GeometryInstance3D).cast_shadow = mode
	for child in node.get_children():
		_set_shadow_mode(child, mode)

func set_cloth_tint(tint: Color) -> void:
	if is_instance_valid(cloth_material):
		cloth_material.albedo_color = tint

func _process(delta: float) -> void:
	if not is_instance_valid(model_instance):
		return
	face_clock += delta
	face_update_accumulator += delta
	if face_update_accumulator >= face_update_interval:
		face_update_accumulator = 0.0
		_apply_face_pose(face_clock)

func _apply_face_pose(time_value: float) -> void:
	if quality == "low":
		return
	var blink_phase := fposmod(time_value + 1.73, 3.45)
	var blink := sin(PI * blink_phase / 0.16) if blink_phase < 0.16 else 0.0
	for entry in face_meshes:
		var instance: MeshInstance3D = entry.mesh
		var indices: Dictionary = entry.indices
		if indices.has("AK_09_EyeBlinkLeft"):
			instance.set_blend_shape_value(indices["AK_09_EyeBlinkLeft"], blink)
		if indices.has("AK_10_EyeBlinkRight"):
			instance.set_blend_shape_value(indices["AK_10_EyeBlinkRight"], blink)
		var gaze := 0.035 + absf(sin(time_value * 0.7)) * 0.035
		if indices.has("AK_11_EyeLookDownLeft"):
			instance.set_blend_shape_value(indices["AK_11_EyeLookDownLeft"], gaze)
		if indices.has("AK_12_EyeLookDownRight"):
			instance.set_blend_shape_value(indices["AK_12_EyeLookDownRight"], gaze)
		var jaw := 0.10 if current_state in ["stumble", "defeat"] else 0.035 if current_state == "victory" else 0.0
		if indices.has("AK_25_JawOpen"):
			instance.set_blend_shape_value(indices["AK_25_JawOpen"], jaw)
		var smile := 0.24 if current_state == "victory" else 0.0
		if indices.has("AK_44_MouthSmileLeft"):
			instance.set_blend_shape_value(indices["AK_44_MouthSmileLeft"], smile)
		if indices.has("AK_45_MouthSmileRight"):
			instance.set_blend_shape_value(indices["AK_45_MouthSmileRight"], smile)

func is_rigged() -> bool:
	return is_instance_valid(skeleton) and is_instance_valid(animation_tree) and skinned_mesh_count > 0 and skeleton.get_bone_count() >= 80

func get_diagnostics() -> Dictionary:
	var bone_names: Array[String] = []
	if is_instance_valid(skeleton):
		for index in range(skeleton.get_bone_count()):
			bone_names.append(skeleton.get_bone_name(index))
	return {
		"character": selected_character,
		"rigged": is_rigged(),
		"jointCount": skeleton.get_bone_count() if is_instance_valid(skeleton) else 0,
		"boneNames": bone_names,
		"requiredBonesPresent": REQUIRED_BONES.filter(func(name: String) -> bool: return bone_names.has(name)).size(),
		"hierarchyValid": hierarchy_errors.is_empty() and is_instance_valid(skeleton),
		"hierarchyErrors": hierarchy_errors.duplicate(),
		"skinnedMeshCount": skinned_mesh_count,
		"nativeClipCount": native_clip_count,
		"proceduralStates": procedural_state_names.duplicate(),
		"stateMachine": is_instance_valid(animation_tree),
		"currentState": current_state,
		"runSpeedFactor": run_speed_factor,
		"blendShapeCount": blend_shape_count,
		"blendShapeMeshes": blend_shape_meshes.duplicate(true),
		"faceMeshCount": face_meshes.size(),
		"faceBoneCount": FACE_BONES.filter(func(name: String) -> bool: return bone_names.has(name)).size(),
		"facialMorphsAvailable": blend_shape_count > 0 and not face_meshes.is_empty(),
		"facialTargets": FACE_TARGETS.duplicate(),
		"clothPanelCount": cloth_pivots.size(),
		"activeClothSegments": 2 if quality == "low" else cloth_pivots.size(),
		"maxClothAngle": max_cloth_angle,
		"quality": quality,
		"errors": rig_errors.duplicate()
	}
