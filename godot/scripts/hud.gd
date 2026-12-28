extends CanvasLayer
class_name RunnerHUD

signal start_requested
signal resume_requested
signal restart_requested
signal pause_requested
signal menu_requested
signal quality_changed(preset: String)

var score_label: Label
var coin_label: Label
var pause_button: Button
var overlay: ColorRect
var panel: PanelContainer
var title_label: Label
var detail_label: Label
var primary_button: Button
var secondary_button: Button
var mode := "menu"
var selected_quality := "medium"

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
	coin_label.text = "COINS  0"
	coin_label.add_theme_font_size_override("font_size", 24)
	top.add_child(coin_label)
	pause_button = Button.new()
	pause_button.text = "Ⅱ"
	pause_button.custom_minimum_size = Vector2(58, 54)
	pause_button.pressed.connect(func(): pause_requested.emit())
	top.add_child(pause_button)

	overlay = ColorRect.new()
	overlay.color = Color(0.025, 0.045, 0.065, 0.84)
	overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.add_child(overlay)
	panel = PanelContainer.new()
	panel.set_anchors_preset(Control.PRESET_CENTER)
	panel.position = Vector2(-240, -205)
	panel.size = Vector2(480, 410)
	root.add_child(panel)
	var content := VBoxContainer.new()
	content.add_theme_constant_override("separation", 18)
	panel.add_child(content)
	title_label = Label.new()
	title_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title_label.add_theme_font_size_override("font_size", 34)
	content.add_child(title_label)
	detail_label = Label.new()
	detail_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	detail_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	detail_label.add_theme_font_size_override("font_size", 19)
	content.add_child(detail_label)
	primary_button = Button.new()
	primary_button.custom_minimum_size = Vector2(0, 58)
	primary_button.pressed.connect(_on_primary)
	content.add_child(primary_button)
	secondary_button = Button.new()
	secondary_button.custom_minimum_size = Vector2(0, 52)
	secondary_button.pressed.connect(_on_secondary)
	content.add_child(secondary_button)

func set_stats(distance: int, coins: int) -> void:
	score_label.text = "DISTANCE  %d m" % distance
	coin_label.text = "COINS  %d" % coins

func show_menu(best: int = 0) -> void:
	mode = "menu"
	overlay.visible = true
	pause_button.visible = false
	title_label.text = "ORBIT RUSH"
	detail_label.text = "3D CITY RUNNER\nBest distance: %d m\nSwipe to move · Jump · Slide" % best
	primary_button.text = "START RUN"
	secondary_button.text = "GRAPHICS: " + selected_quality.to_upper()
	secondary_button.visible = true

func show_pause() -> void:
	mode = "pause"
	overlay.visible = true
	pause_button.visible = false
	title_label.text = "PAUSED"
	detail_label.text = "Your run is safely paused."
	primary_button.text = "RESUME"
	secondary_button.text = "MAIN MENU"

func show_game_over(distance: int, best: int, coins: int) -> void:
	mode = "game_over"
	overlay.visible = true
	pause_button.visible = false
	title_label.text = "RUN OVER"
	detail_label.text = "Distance: %d m\nCoins collected: %d\nBest: %d m" % [distance, coins, best]
	primary_button.text = "RUN AGAIN"
	secondary_button.text = "MAIN MENU"

func show_running() -> void:
	mode = "running"
	overlay.visible = false
	pause_button.visible = true

func _on_primary() -> void:
	match mode:
		"menu": start_requested.emit()
		"pause": resume_requested.emit()
		"game_over": restart_requested.emit()

func _on_secondary() -> void:
	if mode == "menu":
		selected_quality = "medium" if selected_quality == "low" else ("high" if selected_quality == "medium" else "low")
		secondary_button.text = "GRAPHICS: " + selected_quality.to_upper()
		quality_changed.emit(selected_quality)
	elif mode in ["pause", "game_over"]:
		menu_requested.emit()
