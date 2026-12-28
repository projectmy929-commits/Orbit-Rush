extends Node

func _ready() -> void:
	get_tree().create_timer(20.0).timeout.connect(_on_timeout)
	call_deferred("_run_smoke")

func _on_timeout() -> void:
	push_error("Godot gameplay smoke test timed out.")
	get_tree().quit(1)

func _run_smoke() -> void:
	var packed := load("res://scenes/main.tscn") as PackedScene
	assert(packed != null, "Main scene must load")
	var game: Node = packed.instantiate()
	add_child(game)
	await get_tree().process_frame
	var player := game.get_node("Player") as RunnerPlayer
	assert(player != null, "Runner player must exist")
	var hud := game.get_node("HUD") as RunnerHUD
	assert(hud != null, "Mode selection HUD must exist")
	assert(hud.open_world_card.disabled, "Open World must remain locked")
	assert(hud.endless_card.visible and hud.story_card.visible and hud.open_world_card.visible, "Three mode cards must be visible on menu")
	game.call("start_run")
	assert(bool(game.get("running")) and player.active, "Start flow must activate the run")
	player.change_lane(1)
	assert(player.lane_index == 2, "Right lane input must clamp to the right lane")
	player.change_lane(-2)
	assert(player.lane_index == 0, "Left lane input must clamp to the left lane")
	await get_tree().physics_frame
	await get_tree().create_timer(0.1).timeout
	assert(player.is_on_floor(), "Player must stand on generated road collision")
	player.jump()
	assert(player.velocity.y > 0.0, "Jump must apply upward velocity")
	await get_tree().create_timer(1.1).timeout
	assert(player.is_on_floor(), "Player must land after jumping")
	player.slide()
	assert(player.slide_time > 0.0 and player.capsule_shape.height < 1.0, "Slide must lower the collision capsule")
	game.call("pause_run")
	assert(bool(game.get("paused")) and not player.active, "Pause must freeze controls")
	game.call("resume_run")
	assert(not bool(game.get("paused")) and player.active, "Resume must restore controls")
	game.set("distance", 275.0)
	for coin_index in range(10):
		game.call("_on_coin_collected")
	assert(bool(game.get("distance_mission_complete")), "250 m mission should complete")
	assert(bool(game.get("coin_mission_complete")), "10 coin mission should complete")
	player.crash()
	assert(not bool(game.get("running")) and not player.alive, "Collision must end the run")
	var saved := ConfigFile.new()
	assert(saved.load("user://orbit_rush_save.cfg") == OK, "Game over must save progress")
	assert(int(saved.get_value("progress", "wallet_coins", 0)) >= 85, "Run coins and mission rewards must be banked")
	assert(bool(saved.get_value("missions", "distance_250_complete", false)), "Mission completion must persist")
	assert(bool(saved.get_value("missions", "coins_10_complete", false)), "Coin mission completion must persist")
	game.call("return_to_menu")
	assert(hud.mode == "mode_select", "Main menu must return to three-mode selection")
	hud.show_story_chapters()
	assert(hud.mode == "chapter_select" and hud.chapter_buttons[0].visible, "Story chapter selection must open")
	assert(hud.chapter_buttons[1].disabled, "Uncompleted future chapters must stay locked")
	game.set("distance_mission_complete", false)
	game.set("coin_mission_complete", false)
	game.call("start_story_mission", 0)
	assert(game.get("game_mode") == "story" and bool(game.get("running")), "Story chapter must start playable runner gameplay")
	game.set("distance", 125.0)
	for coin_index in range(4): game.call("_on_coin_collected")
	assert(not bool(game.get("distance_mission_complete")) and not bool(game.get("coin_mission_complete")), "Story tokens must not progress Endless missions")
	assert(int(game.get("story_completed_chapter")) == 0, "Story objective completion must unlock chapter one")
	assert(not bool(game.get("running")) and hud.mode == "story_complete", "Story mission should complete on both objectives")
	game.call("return_to_menu")
	assert(hud.mode == "mode_select", "Story completion should return to mode selection")
	print("GODOT SMOKE PASS: three modes, locked Open World, Endless controls/collision/progression, Story chapter objectives/unlock/save, and menu navigation. scene, start, lanes, floor, jump, landing, slide, pause, resume, mission rewards, wallet persistence and collision.")
	get_tree().quit(0)
