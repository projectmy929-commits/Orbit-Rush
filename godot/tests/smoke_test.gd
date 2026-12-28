extends SceneTree

func _initialize() -> void:
	call_deferred("_watchdog")
	call_deferred("_run_smoke")

func _watchdog() -> void:
	await create_timer(12.0).timeout
	push_error("Godot gameplay smoke test timed out before completion.")
	quit(1)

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
	await create_timer(0.1).timeout
	assert(player.is_on_floor(), "Player must stand on the generated road collision")
	player.jump()
	assert(player.velocity.y > 0.0, "Jump must apply upward velocity")
	await create_timer(1.1).timeout
	assert(player.is_on_floor(), "Player must land after the jump")
	player.slide()
	assert(player.slide_time > 0.0 and player.capsule_shape.height < 1.0, "Slide must lower the collision capsule")
	game.pause_run()
	assert(game.paused and not player.active, "Pause must freeze player controls")
	game.resume_run()
	assert(not game.paused and player.active, "Resume must reactivate player controls")
	player.crash()
	assert(not game.running and not player.alive, "Collision must end the run")
	var saved := ConfigFile.new()
	assert(saved.load("user://orbit_rush_save.cfg") == OK, "Game over must save progress")
	game.queue_free()
	print("GODOT SMOKE PASS: scene load, start, lane movement, floor, jump, landing, slide, pause/resume, game over and save.")
	quit(0)
