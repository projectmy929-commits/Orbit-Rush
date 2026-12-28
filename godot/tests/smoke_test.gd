extends SceneTree

func _initialize() -> void:
	call_deferred("_run_smoke")

func _run_smoke() -> void:
	var packed := load("res://scenes/main.tscn") as PackedScene
	assert(packed != null, "Main scene must load")
	var game := packed.instantiate()
	root.add_child(game)
	await process_frame
	var player := game.get_node("Player") as RunnerPlayer
	assert(player != null, "Runner player must exist")
	game.start_run()
	assert(game.running and player.active, "Start button flow must activate the run")
	player.change_lane(1)
	assert(player.lane_index == 2, "Right lane input must clamp to the right lane")
	player.change_lane(-2)
	assert(player.lane_index == 0, "Left lane input must clamp to the left lane")
	await physics_frame
	player.jump()
	assert(player.velocity.y > 0.0, "Jump must apply upward velocity")
	game.pause_run()
	assert(game.paused and not player.active, "Pause must freeze player controls")
	game.resume_run()
	assert(not game.paused and player.active, "Resume must reactivate player controls")
	game._on_player_crashed()
	assert(not game.running and not player.alive, "Collision must end the run")
	game.queue_free()
	print("GODOT SMOKE PASS: scene load, start, lane movement, jump, pause, resume, game over.")
	quit(0)
