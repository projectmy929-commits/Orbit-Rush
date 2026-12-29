extends Node3D

@onready var world: RunnerEnvironment = $World
@onready var player: RunnerPlayer = $Player
@onready var spawner: RunnerSpawner = $Spawner
@onready var hud: RunnerHUD = $HUD
@onready var audio_manager: RunnerAudio = $AudioManager

const SAVE_PATH := "user://orbit_rush_save.cfg"
const DISTANCE_MISSION_TARGET := 250
const COIN_MISSION_TARGET := 10
const DISTANCE_MISSION_REWARD := 50
const COIN_MISSION_REWARD := 25
const STORY_DISTANCE_TARGETS: Array[int] = [120, 180, 240, 300, 360]
const STORY_COIN_TARGETS: Array[int] = [4, 7, 10, 12, 15]
const STORY_COIN_REWARDS: Array[int] = [80, 120, 160, 200, 250]
const STORY_XP_REWARDS: Array[int] = [100, 150, 200, 250, 300]
const STORY_SKIN_REWARDS := {1: "neon", 3: "storm", 4: "monsoon"}
const STORY_ABILITY_REWARDS := {0: "high_jump", 2: "long_slide", 4: "coin_bonus"}

var game_mode := "endless"
var story_chapter := 0
var story_completed_chapter := -1
var story_coins := 0
var chapter_claimed: Array[bool] = [false, false, false, false, false]
var chapter_completed: Array[bool] = [false, false, false, false, false]
var pending_story_chapter := -1
var pending_secret_reward := false
var xp := 0
var player_level := 1
var total_collectibles := 0
var unlocked_skins: Array[String] = ["arjun", "meera", "kabir"]
var unlocked_abilities: Array[String] = ["none"]
var equipped_ability := "none"
var achievements: Array[String] = []
var running := false
var paused := false
var elapsed := 0.0
var distance := 0.0
var coins := 0
var run_speed := 10.5
var best_distance := 0
var wallet_coins := 0
var distance_mission_complete := false
var coin_mission_complete := false
var total_runs := 0
var selected_quality := "medium"
var selected_character := "arjun"
var audio_volume := 0.32
var audio_muted := false
var run_rewards_committed := false
var save_config := ConfigFile.new()

func _ready() -> void:
	load_progress()
	player.crashed.connect(_on_player_crashed)
	player.jump_started.connect(Callable(audio_manager, "jump"))
	player.slide_started.connect(Callable(audio_manager, "slide"))
	spawner.coin_collected.connect(_on_coin_collected)
	hud.start_requested.connect(start_run)
	hud.endless_requested.connect(start_run)
	hud.story_requested.connect(hud.show_story_chapters)
	hud.story_preview_requested.connect(_show_story_intro)
	hud.story_chapter_requested.connect(start_story_mission)
	hud.reward_claim_requested.connect(claim_story_reward)
	hud.ability_requested.connect(_on_ability_requested)
	hud.resume_requested.connect(resume_run)
	hud.restart_requested.connect(start_run)
	hud.pause_requested.connect(pause_run)
	hud.menu_requested.connect(return_to_menu)
	hud.quality_changed.connect(_on_quality_changed)
	hud.audio_setting_changed.connect(_on_audio_setting_changed)
	hud.character_requested.connect(_on_character_requested)
	player.set_active(false)
	spawner.set_active(false)
	player.set_skin(selected_character)
	player.set_ability(equipped_ability)
	player.set_graphics_quality(selected_quality)
	hud.apply_saved_settings(selected_quality, selected_character, audio_volume, audio_muted)
	hud.apply_reward_progress(xp, player_level, unlocked_skins, unlocked_abilities, equipped_ability, total_collectibles, achievements)
	audio_manager.set_volume(audio_volume)
	audio_manager.set_muted(audio_muted)
	_on_quality_changed(selected_quality)
	if pending_story_chapter >= 0 and pending_story_chapter < chapter_claimed.size() and not chapter_claimed[pending_story_chapter]:
		hud.show_story_complete(pending_story_chapter, STORY_COIN_REWARDS[pending_story_chapter], STORY_XP_REWARDS[pending_story_chapter], pending_secret_reward)
	else:
		hud.show_mode_selection(best_distance, wallet_coins, story_completed_chapter)
	_update_mission_hud()

func _process(delta: float) -> void:
	if not running or paused:
		return
	elapsed += delta
	run_speed = minf(19.0, 10.5 + elapsed * 0.12)
	player.set_run_speed(run_speed)
	distance += run_speed * delta
	world.advance(delta, run_speed, distance)
	spawner.advance(delta, run_speed)
	if game_mode == "story":
		_update_story_mission()
	else:
		_update_missions()
	hud.set_stats(int(distance), coins, wallet_coins)

func start_run() -> void:
	game_mode = "endless"
	running = true
	paused = false
	elapsed = 0.0
	distance = 0.0
	coins = 0
	run_speed = 10.5
	run_rewards_committed = false
	total_runs += 1
	world.reset_world()
	player.reset_runner()
	player.set_skin(selected_character)
	spawner.reset_spawner()
	hud.set_stats(0, 0, wallet_coins)
	_update_mission_hud()
	hud.show_running()
	audio_manager.start_run()
	store_progress()

func _show_story_intro(chapter: int) -> void:
	if not RunnerStoryProgress.is_chapter_unlocked(chapter, story_completed_chapter):
		return
	hud.show_story_intro(chapter, STORY_DISTANCE_TARGETS[chapter], STORY_COIN_TARGETS[chapter])

func start_story_mission(chapter: int) -> void:
	if pending_story_chapter >= 0 and pending_story_chapter < chapter_claimed.size() and not chapter_claimed[pending_story_chapter]:
		hud.show_story_complete(pending_story_chapter, STORY_COIN_REWARDS[pending_story_chapter], STORY_XP_REWARDS[pending_story_chapter], pending_secret_reward)
		return
	if not RunnerStoryProgress.is_chapter_unlocked(chapter, story_completed_chapter):
		return
	game_mode = "story"
	story_chapter = chapter
	story_coins = 0
	start_run()
	game_mode = "story"
	hud.set_story_objective(0, STORY_DISTANCE_TARGETS[chapter], 0, STORY_COIN_TARGETS[chapter])

func _update_story_mission() -> void:
	if not running or game_mode != "story":
		return
	var distance_done := int(distance) >= STORY_DISTANCE_TARGETS[story_chapter]
	var coins_done := story_coins >= STORY_COIN_TARGETS[story_chapter]
	hud.set_story_objective(int(distance), STORY_DISTANCE_TARGETS[story_chapter], story_coins, STORY_COIN_TARGETS[story_chapter])
	if distance_done and coins_done:
		_complete_story_mission()

func _complete_story_mission() -> void:
	if not running:
		return
	running = false
	paused = false
	player.set_active(false)
	spawner.set_active(false)
	pending_story_chapter = story_chapter
	# No secret-cache pickup exists in the native runner yet. Keep new chapter
	# clears on the published standard reward path instead of granting a fake find.
	pending_secret_reward = false
	chapter_completed[story_chapter] = true
	best_distance = maxi(best_distance, int(distance))
	store_progress()
	hud.show_story_complete(story_chapter, STORY_COIN_REWARDS[story_chapter], STORY_XP_REWARDS[story_chapter], pending_secret_reward)
	audio_manager.speak_dialogue("chapter_complete")
	audio_manager.game_over()

func claim_story_reward(chapter: int) -> void:
	if chapter < 0 or chapter >= chapter_claimed.size():
		return
	if pending_story_chapter != chapter or chapter_claimed[chapter] or not chapter_completed[chapter]:
		return
	chapter_claimed[chapter] = true
	story_completed_chapter = maxi(story_completed_chapter, chapter)
	wallet_coins += STORY_COIN_REWARDS[chapter]
	xp += STORY_XP_REWARDS[chapter]
	total_collectibles += 1
	if pending_secret_reward:
		wallet_coins += 100
		xp += 50
		total_collectibles += 1
	if chapter in STORY_SKIN_REWARDS:
		var skin_id: String = STORY_SKIN_REWARDS[chapter]
		if skin_id not in unlocked_skins:
			unlocked_skins.append(skin_id)
	if chapter in STORY_ABILITY_REWARDS:
		var ability_id: String = STORY_ABILITY_REWARDS[chapter]
		if ability_id not in unlocked_abilities:
			unlocked_abilities.append(ability_id)
	_update_level()
	_update_achievements(chapter)
	pending_story_chapter = -1
	pending_secret_reward = false
	store_progress()
	hud.apply_reward_progress(xp, player_level, unlocked_skins, unlocked_abilities, equipped_ability, total_collectibles, achievements)
	hud.show_story_claimed(chapter, wallet_coins, xp, player_level, total_collectibles)

func _update_level() -> void:
	player_level = 1 + int(floor(sqrt(float(xp) / 100.0)))

func _update_achievements(chapter: int) -> void:
	_unlock_achievement("first_clear", chapter >= 0)
	_unlock_achievement("chapter_three", story_completed_chapter >= 2)
	_unlock_achievement("all_chapters", story_completed_chapter >= 4)
	_unlock_achievement("relic_collector", total_collectibles >= 5)
	# Migrate the former auto-awarded secret-cache badge to the real claimable
	# chapter-relic milestone; there is no hidden-cache pickup in this edition.
	achievements.erase("secret_finder")
	_unlock_achievement("chapter_relics", total_collectibles >= 2)

func _unlock_achievement(achievement_id: String, condition: bool) -> void:
	if condition and achievement_id not in achievements:
		achievements.append(achievement_id)

func _on_ability_requested(ability_id: String) -> void:
	if ability_id not in unlocked_abilities:
		return
	equipped_ability = ability_id
	player.set_ability(equipped_ability)
	hud.apply_reward_progress(xp, player_level, unlocked_skins, unlocked_abilities, equipped_ability)
	store_progress()

func _is_skin_unlocked(skin_id: String) -> bool:
	return skin_id in unlocked_skins

func pause_run() -> void:
	if not running or paused:
		return
	paused = true
	player.set_active(false)
	spawner.set_active(false)
	hud.show_pause()
	audio_manager.pause_run()

func resume_run() -> void:
	if not running or not paused:
		return
	paused = false
	player.set_active(true)
	spawner.set_active(true)
	hud.show_running()
	audio_manager.start_run()

func return_to_menu() -> void:
	running = false
	paused = false
	player.set_active(false)
	spawner.set_active(false)
	if game_mode == "endless":
		_update_missions()
	store_progress()
	hud.show_mode_selection(best_distance, wallet_coins, story_completed_chapter)
	audio_manager.pause_run()

func _on_player_crashed() -> void:
	if not running:
		return
	running = false
	paused = false
	player.set_active(false)
	spawner.set_active(false)
	if game_mode == "endless":
		_update_missions()
	if not run_rewards_committed:
		wallet_coins += coins
		run_rewards_committed = true
	best_distance = maxi(best_distance, int(distance))
	store_progress()
	if game_mode == "story":
		pending_secret_reward = false
		hud.show_story_failed(story_chapter, int(distance), story_coins)
	else:
		hud.show_game_over(int(distance), best_distance, coins, wallet_coins)
	audio_manager.collision()
	audio_manager.game_over()

func _on_coin_collected() -> void:
	coins += 1 if equipped_ability != "coin_bonus" else 2
	if game_mode == "story":
		story_coins += 1
		audio_manager.coin()
		_update_story_mission()
	else:
		audio_manager.coin()
		_update_missions()
	hud.set_stats(int(distance), coins, wallet_coins)

func _update_missions() -> void:
	var changed := false
	if not distance_mission_complete and int(distance) >= DISTANCE_MISSION_TARGET:
		distance_mission_complete = true
		wallet_coins += DISTANCE_MISSION_REWARD
		changed = true
	if not coin_mission_complete and coins >= COIN_MISSION_TARGET:
		coin_mission_complete = true
		wallet_coins += COIN_MISSION_REWARD
		changed = true
	_update_mission_hud()
	if changed:
		store_progress()

func _update_mission_hud() -> void:
	hud.set_mission_status(
		int(distance),
		coins,
		wallet_coins,
		DISTANCE_MISSION_TARGET,
		COIN_MISSION_TARGET,
		distance_mission_complete,
		coin_mission_complete
	)

func _on_quality_changed(preset: String) -> void:
	selected_quality = preset if preset in ["low", "medium", "high"] else "medium"
	var viewport := get_viewport()
	if selected_quality == "low":
		viewport.scaling_3d_scale = 0.72
	elif selected_quality == "high":
		viewport.scaling_3d_scale = 1.0
	else:
		viewport.scaling_3d_scale = 0.86
	player.set_graphics_quality(selected_quality)
	if is_instance_valid(world):
		world.set_quality(selected_quality)
	store_progress()

func _on_audio_setting_changed(volume: float, muted: bool) -> void:
	audio_volume = clampf(volume, 0.0, 1.0)
	audio_muted = muted or audio_volume <= 0.001
	audio_manager.set_volume(audio_volume)
	audio_manager.set_muted(audio_muted)
	store_progress()

func _on_character_requested(character_id: String) -> void:
	if not _is_skin_unlocked(character_id):
		return
	selected_character = character_id
	player.set_skin(selected_character)
	store_progress()

func load_progress() -> void:
	var error := save_config.load(SAVE_PATH)
	if error != OK:
		return
	best_distance = maxi(0, int(save_config.get_value("run", "best_distance", 0)))
	wallet_coins = maxi(0, int(save_config.get_value("progress", "wallet_coins", 0)))
	total_runs = maxi(0, int(save_config.get_value("progress", "total_runs", 0)))
	distance_mission_complete = bool(save_config.get_value("missions", "distance_250_complete", false))
	coin_mission_complete = bool(save_config.get_value("missions", "coins_10_complete", false))
	story_completed_chapter = clampi(int(save_config.get_value("story", "completed_chapter", -1)), -1, STORY_DISTANCE_TARGETS.size() - 1)
	xp = maxi(0, int(save_config.get_value("progress", "xp", 0)))
	player_level = maxi(1, int(save_config.get_value("progress", "level", 1)))
	total_collectibles = maxi(0, int(save_config.get_value("story", "collectibles", 0)))
	unlocked_skins = save_config.get_value("story", "unlocked_skins", ["arjun", "meera", "kabir"])
	unlocked_abilities = save_config.get_value("story", "unlocked_abilities", ["none"])
	achievements = save_config.get_value("story", "achievements", [])
	equipped_ability = str(save_config.get_value("story", "equipped_ability", "none"))
	pending_story_chapter = int(save_config.get_value("story", "pending_chapter", -1))
	pending_secret_reward = bool(save_config.get_value("story", "pending_secret_reward", false))
	for chapter_index in range(5):
		chapter_claimed[chapter_index] = bool(save_config.get_value("story", "chapter_%d_claimed" % chapter_index, false))
		chapter_completed[chapter_index] = bool(save_config.get_value("story", "chapter_%d_completed" % chapter_index, false))
		if chapter_index <= story_completed_chapter:
			chapter_claimed[chapter_index] = true
			chapter_completed[chapter_index] = true
	selected_quality = str(save_config.get_value("settings", "quality", "medium"))
	selected_character = str(save_config.get_value("settings", "character", "arjun"))
	audio_volume = clampf(float(save_config.get_value("settings", "audio_volume", 0.32)), 0.0, 1.0)
	audio_muted = bool(save_config.get_value("settings", "audio_muted", false))

func store_progress() -> void:
	save_config.set_value("run", "best_distance", best_distance)
	save_config.set_value("progress", "wallet_coins", wallet_coins)
	save_config.set_value("progress", "total_runs", total_runs)
	save_config.set_value("missions", "distance_250_complete", distance_mission_complete)
	save_config.set_value("missions", "coins_10_complete", coin_mission_complete)
	save_config.set_value("story", "completed_chapter", story_completed_chapter)
	save_config.set_value("progress", "xp", xp)
	save_config.set_value("progress", "level", player_level)
	save_config.set_value("story", "collectibles", total_collectibles)
	save_config.set_value("story", "unlocked_skins", unlocked_skins)
	save_config.set_value("story", "unlocked_abilities", unlocked_abilities)
	save_config.set_value("story", "equipped_ability", equipped_ability)
	save_config.set_value("story", "achievements", achievements)
	save_config.set_value("story", "pending_chapter", pending_story_chapter)
	save_config.set_value("story", "pending_secret_reward", pending_secret_reward)
	for chapter_index in range(5):
		save_config.set_value("story", "chapter_%d_claimed" % chapter_index, chapter_claimed[chapter_index])
		save_config.set_value("story", "chapter_%d_completed" % chapter_index, chapter_completed[chapter_index])
	save_config.set_value("settings", "quality", selected_quality)
	save_config.set_value("settings", "character", selected_character)
	save_config.set_value("settings", "audio_volume", audio_volume)
	save_config.set_value("settings", "audio_muted", audio_muted)
	var error := save_config.save(SAVE_PATH)
	if error != OK:
		push_warning("Could not save Orbit Rush progress: %s" % error)
