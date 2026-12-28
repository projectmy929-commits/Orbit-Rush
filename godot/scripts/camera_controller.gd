extends Camera3D

@export var target_path: NodePath
@export var follow_offset := Vector3(0.0, 5.2, 8.5)
@export var follow_smoothing := 5.5
var target: Node3D

func _ready() -> void:
	target = get_node_or_null(target_path) as Node3D
	current = true

func _process(delta: float) -> void:
	if not is_instance_valid(target):
		return
	var desired := target.global_position + follow_offset
	global_position = global_position.lerp(desired, 1.0 - exp(-follow_smoothing * delta))
	var look_target := target.global_position + Vector3(0.0, 1.0, -5.0)
	look_at(look_target, Vector3.UP)
