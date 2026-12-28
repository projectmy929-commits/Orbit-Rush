extends Node3D

@onready var world: RunnerEnvironment = $World
@onready var player: RunnerPlayer = $Player
@onready var spawner: RunnerSpawner = $Spawner
@onready var hud: RunnerHUD = $HUD
@onready var audio_manager: RunnerAudio = $AudioManager

var running := false
var paused := false
var elapsed := 0.0
var distance := 0.0
var coins := 0
var run_speed := 10.5
var best_distance := 0
var save_config := ConfigFile.new()

func _ready() -> void:
	load_progress()
	player.crashed.connect(_on_player_crashed)
	player.jump_started.connect(Callable(audio_manager, "jump"))
	spawner.coin_collected.connect(_on_coin_collected)
	hud.start_requested.connect(start_run)
	hud.resume_requested.connect(resume_run)
	hud.restart_requested.connect(start_run)
	hud.pause_requested.connect(pause_run)
	hud.menu_requested.connect(return_to_menu)
	hud.quality_changed.connect(_on_quality_changed)
	player.set_active(false)
	spawner.set_active(false)
	hud.show_menu(best_distance)

func _process(delta: float) -> void:
	if not running or paused:
		return
	elapsed += delta
	run_speed = minf(19.0, 10.5 + elapsed * 0.12)
	distance += run_speed * delta
	world.advance(delta, run_speed, distance)
	spawner.advance(delta, run_speed)
	hud.set_stats(int(distance), coins)

func start_run() -> void:
	running = true
	paused = false
	elapsed = 0.0
	distance = 0.0
	coins = 0
	run_speed = 10.5
	world.reset_world()
	player.reset_runner()
	spawner.reset_spawner()
	hud.set_stats(0, 0)
	hud.show_running()
	audio_manager.start_run()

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
	store_progress()
	hud.show_menu(best_distance)
	audio_manager.pause_run()

func _on_player_crashed() -> void:
	if not running:
		return
	running = false
	paused = false
	player.set_active(false)
	spawner.set_active(false)
	best_distance = maxi(best_distance, int(distance))
	store_progress()
	hud.show_game_over(int(distance), best_distance, coins)
	audio_manager.game_over()

func _on_coin_collected() -> void:
	coins += 1
	audio_manager.coin()

func _on_quality_changed(preset: String) -> void:
	var viewport := get_viewport()
	if preset == "low":
		viewport.scaling_3d_scale = 0.72
	elif preset == "high":
		viewport.scaling_3d_scale = 1.0
	else:
		viewport.scaling_3d_scale = 0.86

func load_progress() -> void:
	var error := save_config.load("user://orbit_rush_save.cfg")
	if error == OK:
		best_distance = maxi(0, int(save_config.get_value("run", "best_distance", 0)))

func store_progress() -> void:
	save_config.set_value("run", "best_distance", best_distance)
	save_config.save("user://orbit_rush_save.cfg")
