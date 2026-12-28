extends CanvasLayer
class_name RunnerHUD

signal start_requested
signal resume_requested
signal restart_requested
signal pause_requested
signal menu_requested
signal quality_changed(preset: String)
signal audio_setting_changed(volume: float, muted: bool)
signal character_requested(character_id: String)

const CHARACTERS := ["arjun", "meera", "kabir"]
const AUDIO_LEVELS: Array[float] = [0.32, 0.65, 1.0, 0.0]

var score_label: Label
var coin_label: Label
var mission_label: Label
var pause_button: Button
var overlay: ColorRect
var panel: PanelContainer
var title_label: Label
var detail_label: Label
var primary_button: Button
var secondary_button: Button
var audio_button: Button
var character_button: Button
var mode := "menu"
var selected_quality := "medium"
var selected_character := "arjun"
var audio_volume := 0.32
var audio_muted := false

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_build_ui()
	show_menu()

func _build_ui() -> void:
	var root := Control.new()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(root)
	var top := HBoxContainer.new()
	top.position = Vector2(20, 20)
	top.size = Vector2(680, 58)
	root.add_child(top)
	score_label = Label.new()
	score_label.text = "DISTANCE  0 m"
	score_label.add_theme_font_size_override("font_size", 24)
	top.add_child(score_label)
	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(spacer)
	coin_label = Label.new()
	coin_label.text = "RUN  0  ·  WALLET  0"
	coin_label.add_theme_font_size_override("font_size", 18)
	top.add_child(coin_label)
	pause_button = Button.new()
	pause_button.text = "Ⅱ"
	pause_button.custom_minimum_size = Vector2(58, 54)
	pause_button.pressed.connect(func(): pause_requested.emit())
	top.add_child(pause_button)

	mission_label = Label.new()
	mission_label.position = Vector2(20, 82)
	mission_label.size = Vector2(680, 30)
	mission_label.add_theme_font_size_override("font_size", 14)
	mission_label.text = "MISSIONS  250 m · 10 coins"
	root.add_child(mission_label)

	overlay = ColorRect.new()
	overlay.color = Color(0.025, 0.045, 0.065, 0.84)
	overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.add_child(overlay)
	panel = PanelContainer.new()
	panel.set_anchors_preset(Control.PRESET_CENTER)
	panel.position = Vector2(-240, -280)
	panel.size = Vector2(480, 560)
	root.add_child(panel)
	var content := VBoxContainer.new()
	content.add_theme_constant_override("separation", 14)
	panel.add_child(content)
	title_label = Label.new()
	title_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title_label.add_theme_font_size_override("font_size", 34)
	content.add_child(title_label)
	detail_label = Label.new()
	detail_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	detail_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	detail_label.add_theme_font_size_override("font_size", 18)
	content.add_child(detail_label)
	primary_button = Button.new()
	primary_button.custom_minimum_size = Vector2(0, 58)
	primary_button.pressed.connect(_on_primary)
	content.add_child(primary_button)
	secondary_button = Button.new()
	secondary_button.custom_minimum_size = Vector2(0, 52)
	secondary_button.pressed.connect(_on_secondary)
	content.add_child(secondary_button)
	audio_button = Button.new()
	audio_button.custom_minimum_size = Vector2(0, 48)
	audio_button.pressed.connect(_on_audio_pressed)
	content.add_child(audio_button)
	character_button = Button.new()
	character_button.custom_minimum_size = Vector2(0, 48)
	character_button.pressed.connect(_on_character_pressed)
	content.add_child(character_button)

func apply_saved_settings(quality: String, character_id: String, volume: float, muted: bool) -> void:
	selected_quality = quality if quality in ["low", "medium", "high"] else "medium"
	selected_character = character_id if character_id in CHARACTERS else "arjun"
	audio_volume = clampf(volume, 0.0, 1.0)
	audio_muted = muted or audio_volume <= 0.001
	_refresh_setting_buttons()

func set_stats(distance: int, coins: int, wallet: int) -> void:
	score_label.text = "DISTANCE  %d m" % distance
	coin_label.text = "RUN  %d  ·  WALLET  %d" % [coins, wallet]

func set_mission_status(distance: int, coins: int, wallet: int, distance_target: int, coin_target: int, distance_done: bool, coins_done: bool) -> void:
	var distance_mark := "✓" if distance_done else "%d/%d m" % [mini(distance, distance_target), distance_target]
	var coin_mark := "✓" if coins_done else "%d/%d" % [mini(coins, coin_target), coin_target]
	mission_label.text = "MISSIONS  DISTANCE %s  ·  COINS %s  ·  WALLET %d" % [distance_mark, coin_mark, wallet]

func show_menu(best: int = 0, wallet: int = 0) -> void:
	mode = "menu"
	overlay.visible = true
	pause_button.visible = false
	title_label.text = "ORBIT RUSH"
	detail_label.text = "3D CITY RUNNER\nBest distance: %d m\nWallet: %d coins\nSwipe to move · Jump · Slide" % [best, wallet]
	primary_button.text = "START RUN"
	secondary_button.text = "GRAPHICS: " + selected_quality.to_upper()
	secondary_button.visible = true
	audio_button.visible = true
	character_button.visible = true
	_refresh_setting_buttons()

func show_pause() -> void:
	mode = "pause"
	overlay.visible = true
	pause_button.visible = false
	title_label.text = "PAUSED"
	detail_label.text = "Your run is safely paused."
	primary_button.text = "RESUME"
	secondary_button.text = "MAIN MENU"
	audio_button.visible = true
	character_button.visible = false
	_refresh_setting_buttons()

func show_game_over(distance: int, best: int, coins: int, wallet: int) -> void:
	mode = "game_over"
	overlay.visible = true
	pause_button.visible = false
	title_label.text = "RUN OVER"
	detail_label.text = "Distance: %d m\nRun coins: %d\nWallet: %d\nBest: %d m" % [distance, coins, wallet, best]
	primary_button.text = "RUN AGAIN"
	secondary_button.text = "MAIN MENU"
	audio_button.visible = true
	character_button.visible = true
	_refresh_setting_buttons()

func show_running() -> void:
	mode = "running"
	overlay.visible = false
	pause_button.visible = true

func _refresh_setting_buttons() -> void:
	secondary_button.text = "GRAPHICS: " + selected_quality.to_upper()
	var sound_text := "OFF" if audio_muted else "%d%%" % roundi(audio_volume * 100.0)
	audio_button.text = "SOUND: " + sound_text
	character_button.text = "RUNNER: " + selected_character.to_upper()

func _on_primary() -> void:
	match mode:
		"menu": start_requested.emit()
		"pause": resume_requested.emit()
		"game_over": restart_requested.emit()

func _on_secondary() -> void:
	if mode == "menu":
		selected_quality = "medium" if selected_quality == "low" else ("high" if selected_quality == "medium" else "low")
		_refresh_setting_buttons()
		quality_changed.emit(selected_quality)
	elif mode in ["pause", "game_over"]:
		menu_requested.emit()

func _on_audio_pressed() -> void:
	var next_index := 0
	for index in range(AUDIO_LEVELS.size()):
		if is_equal_approx(AUDIO_LEVELS[index], audio_volume):
			next_index = (index + 1) % AUDIO_LEVELS.size()
			break
	audio_volume = AUDIO_LEVELS[next_index]
	audio_muted = audio_volume <= 0.001
	_refresh_setting_buttons()
	audio_setting_changed.emit(audio_volume, audio_muted)

func _on_character_pressed() -> void:
	var index := CHARACTERS.find(selected_character)
	selected_character = CHARACTERS[(index + 1) % CHARACTERS.size()]
	_refresh_setting_buttons()
	character_requested.emit(selected_character)
