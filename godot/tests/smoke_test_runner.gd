extends Node

func _ready() -> void:
	get_tree().create_timer(60.0).timeout.connect(_on_timeout)
	call_deferred("_run_smoke")

func _fail_smoke(message: String) -> bool:
	push_error("GODOT SMOKE FAIL: " + message)
	get_tree().quit(1)
	return false

func _advance_run_distance(game: Node, spawner: RunnerSpawner, target_distance: float) -> bool:
	spawner.set_active(false)
	var frames := 0
	while float(game.get("distance")) < target_distance and bool(game.get("running")) and frames < 1200:
		# Drive the same production frame-update path in deterministic 0.25 s steps.
		game.call("_process", 0.25)
		frames += 1
	if float(game.get("distance")) < target_distance:
		return _fail_smoke("Production run loop failed to advance distance to %d m (actual %d m, running=%s)" % [int(target_distance), int(game.get("distance")), str(game.get("running"))])
	return true

func _collect_real_coins(game: Node, spawner: RunnerSpawner, player: RunnerPlayer, count: int) -> bool:
	spawner.set_active(false)
	for coin_index in range(count):
		if not bool(game.get("running")):
			return _fail_smoke("Run ended before route coin %d/%d" % [coin_index + 1, count])
		var coins_before := int(game.get("coins"))
		var story_coins_before := int(game.get("story_coins"))
		# Use the production Area3D coin factory, then align that pickup with the
		# runner's actual world transform and wait for the physics overlap signal.
		spawner.call("_spawn_item", "coin", "none", player.lane_index, player.position.z)
		if spawner.items.is_empty():
			return _fail_smoke("Production coin factory did not register an Area3D node")
		var coin := spawner.items.back() as Area3D
		coin.global_position = player.global_position + Vector3(0.0, 0.05, 0.0)
		coin.collision_mask = player.collision_layer
		coin.monitoring = true
		coin.monitorable = true
		coin.force_update_transform()
		for _frame in range(30):
			await get_tree().physics_frame
			if int(game.get("coins")) > coins_before:
				break
		var expected_run_delta := 2 if player.equipped_ability == "coin_bonus" else 1
		if int(game.get("coins")) != coins_before + expected_run_delta:
			return _fail_smoke("Coin Area3D overlap failed on pickup %d/%d: before=%d after=%d expectedDelta=%d player=%s coin=%s monitoring=%s collisionMask=%d overlapsBody=%s" % [
				coin_index + 1, count, coins_before, int(game.get("coins")), expected_run_delta,
				str(player.global_position), str(coin.global_position), str(coin.monitoring),
				coin.collision_mask, str(coin.overlaps_body(player))
			])
		if str(game.get("game_mode")) == "story" and int(game.get("story_coins")) != story_coins_before + 1:
			return _fail_smoke("Story route-token pickup failed on coin %d/%d" % [coin_index + 1, count])
	return true

func _collide_with_traffic(spawner: RunnerSpawner, player: RunnerPlayer) -> bool:
	spawner.set_active(false)
	# A traffic Area3D overlaps the runner capsule; the production body_entered
	# handler calls RunnerPlayer.can_clear_obstacle and crashes an unprotected run.
	spawner.call("_spawn_item", "obstacle", "traffic", player.lane_index, player.position.z)
	if spawner.items.is_empty():
		return _fail_smoke("Production traffic factory did not register an Area3D node")
	var traffic := spawner.items.back() as Area3D
	traffic.global_position = player.global_position
	traffic.collision_mask = player.collision_layer
	traffic.monitoring = true
	traffic.monitorable = true
	traffic.force_update_transform()
	for _frame in range(30):
		await get_tree().physics_frame
		if not player.alive:
			return true
	return _fail_smoke("Traffic Area3D did not produce a player collision: player=%s traffic=%s overlapsBody=%s" % [str(player.global_position), str(traffic.global_position), str(traffic.overlaps_body(player))])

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
	var spawner := game.get_node("Spawner") as RunnerSpawner
	assert(player != null and spawner != null, "Runner player and obstacle spawner must exist")
	var rig_diagnostics: Dictionary = player.call("get_rig_diagnostics")
	assert(bool(rig_diagnostics.get("rigged", false)), "Native runner must instantiate a validated imported GLB humanoid rig; " + str(rig_diagnostics.get("loadError", rig_diagnostics.get("errors", []))))
	assert(int(rig_diagnostics.get("jointCount", 0)) >= 80, "Native humanoid Skeleton3D must retain 80 joints")
	assert(int(rig_diagnostics.get("requiredBonesPresent", 0)) >= 25, "Native rig must include its full biped hierarchy, fingers and toes")
	assert(bool(rig_diagnostics.get("hierarchyValid", false)), "Native humanoid joints must retain their connected parent hierarchy")
	assert(int(rig_diagnostics.get("skinnedMeshCount", 0)) > 0, "Native character must contain imported skinned meshes")
	assert(int(rig_diagnostics.get("nativeClipCount", 0)) >= 20, "Native runner must load the shared male animation pack")
	assert(bool(rig_diagnostics.get("stateMachine", false)), "Native runner must create an AnimationTree state machine")
	assert(int(rig_diagnostics.get("faceBoneCount", 0)) >= 3, "Native humanoid must retain jaw and eye bones even when imported morph targets are unavailable")
	assert(int(rig_diagnostics.get("clothPanelCount", 0)) == 3, "Dynamic cloth panels must attach to the humanoid pelvis bone")
	var audio_manager := game.get_node("AudioManager") as RunnerAudio
	assert(audio_manager != null, "Native audio manager must exist")
	var audio_diagnostics: Dictionary = audio_manager.call("get_audio_diagnostics")
	assert(bool(audio_diagnostics.get("streamReady", false)) and bool(audio_diagnostics.get("streamPlaying", false)), "Generated native audio stream must initialize and play")
	for dialogue_event in ["start", "jump", "slide", "coin", "chapter_complete", "game_over"]:
		assert(dialogue_event in audio_diagnostics.get("dialogueEvents", []), "Original Hindi TTS dialogue event must be defined: " + dialogue_event)
	assert(int(audio_diagnostics.get("dialogueCooldowns", {}).get("coin", 0)) > 10000, "Coin dialogue must have its own long cooldown")
	assert(bool(audio_diagnostics.get("ttsEnabledInProject", false)), "Native project must explicitly enable Godot TTS")
	assert(audio_diagnostics.get("hindiVoiceAvailable", false) or audio_diagnostics.get("voiceLanguage", "") == "", "Native speech must only select an installed Hindi voice")
	assert(int(audio_diagnostics.get("ttsVolumePercent", 0)) == 32, "Normalized audio volume must scale to the 0–100 TTS volume range")
	audio_manager.set_volume(0.2)
	assert(is_equal_approx(float(audio_manager.get("master_gain")), 0.2), "Audio slider must update native mix gain")
	audio_manager.set_muted(true)
	assert(bool(audio_manager.get("muted")), "Mute must update the native audio manager")
	audio_manager.set_muted(false)
	audio_manager.jump()
	assert(is_equal_approx(float(audio_manager.get("tone_frequency")), 520.0), "Jump must emit its original sound cue")
	audio_manager.slide()
	assert(is_equal_approx(float(audio_manager.get("tone_frequency")), 310.0), "Slide must emit its original sound cue")
	audio_manager.set_volume(0.32)
	var hud := game.get_node("HUD") as RunnerHUD
	assert(hud != null, "Mode selection HUD must exist")
	assert(hud.open_world_card.disabled, "Open World must remain locked")
	var world := game.get_node("World") as RunnerEnvironment
	assert(world != null, "Procedural city environment must exist")
	world.call("set_quality", "medium")
	var graphics_diagnostics: Dictionary = world.call("get_graphics_diagnostics")
	assert(float(graphics_diagnostics.get("metallic", 0.0)) >= 0.65, "Native metal props must use a metallic PBR material")
	assert(bool(graphics_diagnostics.get("roughnessMap", false)) and bool(graphics_diagnostics.get("normalMap", false)), "Native metal must bind roughness and normal maps")
	assert(int(graphics_diagnostics.get("windowVariants", 0)) >= 3 and int(graphics_diagnostics.get("signVariants", 0)) >= 3, "Native city must reuse varied emissive window and sign materials")
	assert(int(graphics_diagnostics.get("nightLightCount", 99)) <= 7, "Native city must cap dynamic night lights to one per recycled segment")
	assert(int(graphics_diagnostics.get("batchedCityMeshes", 0)) > 0 and int(graphics_diagnostics.get("batchedCityMeshes", 99)) <= 84, "Native rails, windows, signs and new facade details must use a capped set of per-segment MultiMesh batches")
	assert(int(graphics_diagnostics.get("proceduralDetailBatches", 0)) >= 28, "Every recycled city segment must batch balcony and rooftop detail groups")
	assert(int(graphics_diagnostics.get("batchedCityInstances", 0)) >= 300, "Native procedural facade details must populate the batched city meshes")
	assert(bool(graphics_diagnostics.get("glowEnabled", false)), "Medium graphics must enable controlled environment glow")
	world.call("advance", 0.0, 0.0, 900.0)
	graphics_diagnostics = world.call("get_graphics_diagnostics")
	assert(int(graphics_diagnostics.get("stage", -1)) == 2, "Night stage must be selected at the configured distance threshold")
	assert(float(graphics_diagnostics.get("windowEmission", 0.0)) > 0.0 and float(graphics_diagnostics.get("signEmission", 0.0)) > 0.0, "Night stage must energize window and sign emission")
	assert(int(graphics_diagnostics.get("nightLightVisibleCount", 0)) > 0, "Night stage must enable the capped streetlight fill")
	world.call("advance", 0.0, 0.0, 0.0)
	graphics_diagnostics = world.call("get_graphics_diagnostics")
	assert(float(graphics_diagnostics.get("windowEmission", -1.0)) == 0.0, "Daytime windows must not self-illuminate")
	world.call("set_quality", "low")
	graphics_diagnostics = world.call("get_graphics_diagnostics")
	assert(not bool(graphics_diagnostics.get("glowEnabled", true)), "Low graphics must disable bloom/glow")
	world.call("set_quality", "medium")
	assert(hud.endless_card.visible and hud.story_card.visible and hud.open_world_card.visible, "Three mode cards must be visible on menu")
	game.call("start_run")
	assert(bool(game.get("running")) and player.active, "Start flow must activate the run")
	var cloth_diagnostics: Dictionary = player.call("get_cloth_diagnostics")
	assert(int(cloth_diagnostics.get("panelCount", 0)) == 3 and cloth_diagnostics.get("quality", "") == "medium", "Native rig must create three pelvis-attached spring-driven fabric segments at Medium quality")
	player.call("set_run_speed", 18.5)
	rig_diagnostics = player.call("get_rig_diagnostics")
	assert(float(rig_diagnostics.get("runSpeedFactor", 0.0)) > 1.0, "Run animation speed must follow gameplay speed")
	player.call("set_graphics_quality", "low")
	rig_diagnostics = player.call("get_rig_diagnostics")
	assert(rig_diagnostics.get("quality", "") == "low", "Rig animation and facial update quality must follow the Low preset")
	player.call("set_graphics_quality", "medium")
	player.call("set_run_speed", 10.5)
	player.change_lane(1)
	assert(player.lane_index == 2, "Right lane input must clamp to the right lane")
	assert(player.call("get_rig_diagnostics").get("currentState", "") == "turn_right", "Right lane input must request the right-turn animation")
	player.change_lane(-2)
	assert(player.lane_index == 0, "Left lane input must clamp to the left lane")
	await get_tree().physics_frame
	await get_tree().create_timer(0.1).timeout
	assert(player.is_on_floor(), "Player must stand on generated road collision")
	player.jump()
	assert(player.velocity.y > 0.0, "Jump must apply upward velocity")
	assert(player.call("get_rig_diagnostics").get("currentState", "") == "jump", "Jump input must trigger the imported humanoid rig animation")
	await get_tree().create_timer(1.1).timeout
	assert(player.is_on_floor(), "Player must land after jumping")
	cloth_diagnostics = player.call("get_cloth_diagnostics")
	assert(is_finite(float(cloth_diagnostics.get("maxAngle", -1.0))) and float(cloth_diagnostics.get("maxAngle", 0.0)) >= 0.0, "Native cloth spring state must remain finite after jump and landing")
	player.call("set_graphics_quality", "low")
	cloth_diagnostics = player.call("get_cloth_diagnostics")
	assert(int(cloth_diagnostics.get("activeSegments", 0)) == 2, "Low quality must reduce native cloth simulation work")
	player.call("set_graphics_quality", "high")
	cloth_diagnostics = player.call("get_cloth_diagnostics")
	assert(int(cloth_diagnostics.get("activeSegments", 0)) == 3, "High quality must restore all native cloth spring segments")
	player.call("set_graphics_quality", "medium")
	player.slide()
	assert(player.slide_time > 0.0 and player.capsule_shape.height < 1.0, "Slide must lower the collision capsule")
	assert(player.call("get_rig_diagnostics").get("currentState", "") == "slide", "Slide input must trigger the rigged slide animation")
	game.call("pause_run")
	assert(bool(game.get("paused")) and not player.active, "Pause must freeze controls")
	game.call("resume_run")
	assert(not bool(game.get("paused")) and player.active, "Resume must restore controls")
	if not _advance_run_distance(game, spawner, 250.0): return
	if not await _collect_real_coins(game, spawner, player, 10): return
	assert(bool(game.get("distance_mission_complete")), "250 m mission should complete")
	assert(bool(game.get("coin_mission_complete")), "10 coin mission should complete")
	if not await _collide_with_traffic(spawner, player): return
	assert(not bool(game.get("running")) and not player.alive, "A real traffic Area3D collision must end the run")
	var saved := ConfigFile.new()
	assert(saved.load("user://orbit_rush_save.cfg") == OK, "Game over must save progress")
	assert(int(saved.get_value("progress", "wallet_coins", 0)) >= 85, "Run coins and mission rewards must be banked")
	assert(bool(saved.get_value("missions", "distance_250_complete", false)), "Mission completion must persist")
	assert(bool(saved.get_value("missions", "coins_10_complete", false)), "Coin mission completion must persist")
	game.call("return_to_menu")
	assert(hud.mode == "mode_select", "Main menu must return to three-mode selection")
	hud.show_story_chapters()
	assert(hud.mode == "chapter_select" and hud.chapter_buttons[0].visible, "Story chapter selection must open")
	hud.show_story_intro(-9, 120, 4)
	assert(hud.active_chapter == 0 and hud.title_label.text == "THE FIRST CHASE", "Story intro must safely clamp negative chapter indices before all lookups")
	hud.show_story_intro(99, 360, 15)
	assert(hud.active_chapter == 4 and hud.title_label.text == "FINAL HORIZON", "Story intro must safely clamp oversized chapter indices before all lookups")
	hud.show_story_chapters()
	assert(hud.chapter_buttons[1].disabled, "Uncompleted future chapters must stay locked")
	var endless_distance_claimed := bool(game.get("distance_mission_complete"))
	var endless_coins_claimed := bool(game.get("coin_mission_complete"))
	game.call("start_story_mission", 0)
	assert(game.get("game_mode") == "story" and bool(game.get("running")), "Story chapter must start playable runner gameplay")
	if not _advance_run_distance(game, spawner, 120.0): return
	if not await _collect_real_coins(game, spawner, player, 4): return
	assert(bool(game.get("distance_mission_complete")) == endless_distance_claimed and bool(game.get("coin_mission_complete")) == endless_coins_claimed, "Story objectives must not mutate Endless mission completion flags")
	assert(int(game.get("story_completed_chapter")) == -1, "Chapter progression must wait until reward claim")
	assert(not bool(game.get("running")) and hud.mode == "reward_claim", "Story mission should open the claimable reward screen")
	var pre_claim_wallet := int(game.get("wallet_coins"))
	var pending_save := ConfigFile.new()
	assert(pending_save.load("user://orbit_rush_save.cfg") == OK and int(pending_save.get_value("story", "pending_chapter", -1)) == 0, "Pending reward must survive app restart")
	game.call("claim_story_reward", 0)
	assert(int(game.get("story_completed_chapter")) == 0, "Claiming chapter reward must unlock next chapter")
	assert(bool(game.get("chapter_claimed")[0]), "Chapter reward must be marked claimed")
	assert(int(game.get("xp")) >= 100 and "high_jump" in game.get("unlocked_abilities"), "Chapter one claim must grant its standard XP and unlock high jump")
	assert(not bool(game.get("pending_secret_reward")), "New chapter clears must not invent a secret-cache reward without a real cache pickup")
	assert(int(game.get("wallet_coins")) == pre_claim_wallet + 80, "Chapter one must award only its published standard coin reward")
	var claimed_wallet := int(game.get("wallet_coins"))
	game.call("claim_story_reward", 0)
	assert(int(game.get("wallet_coins")) == claimed_wallet, "Duplicate chapter claims must not pay rewards twice")
	assert(claimed_wallet > pre_claim_wallet, "First claim must add the chapter reward")
	assert(hud.mode == "story_claimed", "Claim should show reward confirmation")
	game.call("_on_ability_requested", "high_jump")
	assert(player.get("equipped_ability") == "high_jump", "Unlocked ability must be usable by the player")
	var distance_targets: Array = game.get("STORY_DISTANCE_TARGETS")
	var coin_targets: Array = game.get("STORY_COIN_TARGETS")
	for chapter_index in range(1, 5):
		game.call("start_story_mission", chapter_index)
		assert(game.get("game_mode") == "story" and int(game.get("story_chapter")) == chapter_index and bool(game.get("running")), "Each unlocked chapter must start through the real story flow")
		if not _advance_run_distance(game, spawner, float(distance_targets[chapter_index])): return
		if not await _collect_real_coins(game, spawner, player, int(coin_targets[chapter_index])): return
		assert(not bool(game.get("running")) and hud.mode == "reward_claim", "Each chapter must complete through the production distance loop and Area3D coin pickups")
		assert(int(game.get("pending_story_chapter")) == chapter_index, "Completed chapter must persist the correct pending reward")
		assert(not bool(game.get("pending_secret_reward")), "Standard chapter clear must not award an uncollected secret cache")
		game.call("claim_story_reward", chapter_index)
		assert(int(game.get("story_completed_chapter")) == chapter_index, "Claiming each chapter must unlock the next chapter in order")
	assert("neon" in game.get("unlocked_skins") and "storm" in game.get("unlocked_skins") and "monsoon" in game.get("unlocked_skins"), "All chapter skins must unlock")
	assert("long_slide" in game.get("unlocked_abilities") and "coin_bonus" in game.get("unlocked_abilities"), "All chapter abilities must unlock")
	game.call("_on_ability_requested", "long_slide")
	game.call("start_run")
	spawner.set_active(false)
	player.slide()
	assert(is_equal_approx(float(player.get("slide_time")), 1.0), "Long-slide ability must extend slide gameplay in an active run")
	game.call("_on_ability_requested", "coin_bonus")
	var coins_before_bonus := int(game.get("coins"))
	if not await _collect_real_coins(game, spawner, player, 1): return
	assert(int(game.get("coins")) == coins_before_bonus + 2, "Coin-bonus ability must double a real Area3D coin pickup")
	game.call("_on_character_requested", "neon")
	assert(game.get("selected_character") == "neon" and player.get("selected_skin") == "neon", "Unlocked skin must be selectable and applied")
	assert("all_chapters" in game.get("achievements"), "Completing all five chapters must unlock the story achievement")
	assert("chapter_relics" in game.get("achievements") and "secret_finder" not in game.get("achievements"), "Chapter relic progress must award the real relic milestone, not an unimplemented secret-finder badge")
	if not await _collide_with_traffic(spawner, player): return
	assert(not bool(game.get("running")), "Traffic collision must end the post-progression Endless test run")
	game.call("store_progress")
	var reward_save := ConfigFile.new()
	assert(reward_save.load("user://orbit_rush_save.cfg") == OK, "Reward progress must persist to save")
	assert(bool(reward_save.get_value("story", "chapter_0_claimed", false)), "Claimed reward must persist")
	assert("monsoon" in reward_save.get_value("story", "unlocked_skins", []), "Unlocked skins must persist")
	game.call("return_to_menu")
	assert(hud.mode == "mode_select", "Story completion should return to mode selection")
	hud.show_story_chapters()
	assert(hud.chapter_buttons.size() == 5 and not hud.chapter_buttons[1].disabled, "Five chapter progression must unlock the next chapter after claim")
	game.call("start_story_mission", 4)
	await _collide_with_traffic(spawner, player)
	assert(hud.mode == "story_failed" and not bool(game.get("running")), "Story traffic collision must show chapter failure instead of Endless game-over")
	hud.call("_on_primary")
	assert(bool(game.get("running")) and game.get("game_mode") == "story" and int(game.get("story_chapter")) == 4, "Retry Chapter must restart the same Story chapter, not launch Endless")
	game.call("return_to_menu")
	print("GODOT SMOKE PASS: three modes, locked Open World, Endless controls/collision/progression, Story chapter objectives/unlock/save, and menu navigation. scene, start, lanes, floor, jump, landing, slide, pause, resume, mission rewards, wallet persistence and collision.")
	get_tree().quit(0)
