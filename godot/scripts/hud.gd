extends CanvasLayer
class_name RunnerHUD

signal start_requested
signal endless_requested
signal story_requested
signal story_chapter_requested(chapter: int)
signal story_preview_requested(chapter: int)
signal resume_requested
signal restart_requested
signal pause_requested
signal menu_requested
signal quality_changed(preset: String)
signal audio_setting_changed(volume: float, muted: bool)
signal character_requested(character_id: String)
signal reward_claim_requested(chapter: int)
signal ability_requested(ability_id: String)

const CHARACTERS := ["arjun", "meera", "kabir"]
const AUDIO_LEVELS: Array[float] = [0.32, 0.65, 1.0, 0.0]
const CHAPTER_TITLES := ["THE FIRST CHASE", "OLD CITY RUN", "MONSOON ESCAPE", "NIGHT PURSUIT", "FINAL HORIZON"]

var score_label: Label
var coin_label: Label
var mission_label: Label
var pause_button: Button
var overlay: ColorRect
var panel: PanelContainer
var content: VBoxContainer
var title_label: Label
var detail_label: Label
var primary_button: Button
var secondary_button: Button
var audio_button: Button
var character_button: Button
var ability_button: Button
var level_label: Label
var unlocked_skins: Array[String] = ["arjun", "meera", "kabir"]
var unlocked_abilities: Array[String] = ["none"]
var equipped_ability := "none"
var current_xp := 0
var current_level := 1
var total_relics := 0
var achievement_ids: Array[String] = []
var endless_card: Button
var story_card: Button
var open_world_card: Button
var chapter_buttons: Array[Button] = []
var mode := "menu"
var selected_quality := "medium"
var selected_character := "arjun"
var audio_volume := 0.32
var audio_muted := false
var saved_story_chapter := -1
var active_chapter := 0

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_build_ui()
	show_mode_selection()

func _build_ui() -> void:
	var root := Control.new()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(root)
	var top := HBoxContainer.new()
	top.set_anchors_preset(Control.PRESET_TOP_WIDE)
	top.offset_left = 18
	top.offset_top = 14
	top.offset_right = -18
	top.offset_bottom = 68
	root.add_child(top)
	score_label = Label.new()
	score_label.text = "DISTANCE  0 m"
	score_label.add_theme_font_size_override("font_size", 22)
	top.add_child(score_label)
	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(spacer)
	coin_label = Label.new()
	coin_label.text = "RUN  0  ·  WALLET  0"
	top.add_child(coin_label)
	pause_button = Button.new()
	pause_button.text = "Ⅱ"
	pause_button.custom_minimum_size = Vector2(54, 48)
	pause_button.pressed.connect(func(): pause_requested.emit())
	top.add_child(pause_button)
	mission_label = Label.new()
	mission_label.position = Vector2(18, 76)
	mission_label.size = Vector2(720, 34)
	mission_label.add_theme_font_size_override("font_size", 14)
	root.add_child(mission_label)

	overlay = ColorRect.new()
	overlay.color = Color(0.015, 0.035, 0.06, 0.9)
	overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.add_child(overlay)
	panel = PanelContainer.new()
	panel.anchor_left = 0.5
	panel.anchor_top = 0.5
	panel.anchor_right = 0.5
	panel.anchor_bottom = 0.5
	panel.offset_left = -minf(260.0, get_viewport().get_visible_rect().size.x * 0.46)
	panel.offset_right = minf(260.0, get_viewport().get_visible_rect().size.x * 0.46)
	panel.offset_top = -minf(330.0, get_viewport().get_visible_rect().size.y * 0.46)
	panel.offset_bottom = minf(330.0, get_viewport().get_visible_rect().size.y * 0.46)
	root.add_child(panel)
	content = VBoxContainer.new()
	content.add_theme_constant_override("separation", 10)
	panel.add_child(content)
	title_label = Label.new()
	title_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title_label.add_theme_font_size_override("font_size", 30)
	content.add_child(title_label)
	detail_label = Label.new()
	detail_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	detail_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	detail_label.add_theme_font_size_override("font_size", 15)
	content.add_child(detail_label)
	endless_card = _make_card("🏃  ENDLESS RUNNER\nPLAY NOW  ·  Infinite city run")
	endless_card.pressed.connect(func(): endless_requested.emit())
	content.add_child(endless_card)
	story_card = _make_card("📖  STORY RUNNER\nPLAY NOW  ·  Chapters & missions")
	story_card.pressed.connect(func(): story_requested.emit())
	content.add_child(story_card)
	open_world_card = _make_card("🌐  OPEN WORLD\nCOMING SOON  ·  Locked preview")
	open_world_card.disabled = true
	content.add_child(open_world_card)
	primary_button = Button.new()
	primary_button.custom_minimum_size = Vector2(0, 54)
	primary_button.pressed.connect(_on_primary)
	content.add_child(primary_button)
	secondary_button = Button.new()
	secondary_button.custom_minimum_size = Vector2(0, 48)
	secondary_button.pressed.connect(_on_secondary)
	content.add_child(secondary_button)
	audio_button = Button.new()
	audio_button.custom_minimum_size = Vector2(0, 42)
	audio_button.pressed.connect(_on_audio_pressed)
	content.add_child(audio_button)
	character_button = Button.new()
	character_button.custom_minimum_size = Vector2(0, 42)
	character_button.pressed.connect(_on_character_pressed)
	content.add_child(character_button)
	ability_button = Button.new()
	ability_button.custom_minimum_size = Vector2(0, 42)
	ability_button.pressed.connect(_on_ability_pressed)
	content.add_child(ability_button)
	level_label = Label.new()
	level_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	content.add_child(level_label)
	for index in range(CHAPTER_TITLES.size()):
		var chapter_button := _make_card("")
		chapter_button.pressed.connect(_on_chapter_pressed.bind(index))
		chapter_buttons.append(chapter_button)
		content.add_child(chapter_button)

func _make_card(caption: String) -> Button:
	var button := Button.new()
	button.text = caption
	button.custom_minimum_size = Vector2(0, 72)
	button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	button.add_theme_font_size_override("font_size", 17)
	return button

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

func set_story_objective(distance: int, distance_target: int, coins: int, coin_target: int) -> void:
	mission_label.text = "CHAPTER OBJECTIVE  ·  DISTANCE %d/%d m  ·  COINS %d/%d" % [mini(distance, distance_target), distance_target, mini(coins, coin_target), coin_target]

func show_mode_selection(best: int = 0, wallet: int = 0, completed_chapter: int = -1) -> void:
	mode = "mode_select"
	saved_story_chapter = completed_chapter
	_set_menu_visibility(true, false)
	title_label.text = "ORBIT RUSH"
	detail_label.text = "CHOOSE YOUR ADVENTURE\nBEST RUN  %d m     WALLET  %d" % [best, wallet]
	endless_card.visible = true
	story_card.visible = true
	open_world_card.visible = true
	open_world_card.disabled = true
	primary_button.visible = false
	secondary_button.visible = true
	secondary_button.text = "GRAPHICS: " + selected_quality.to_upper()
	audio_button.visible = true
	character_button.visible = true
	ability_button.visible = true
	level_label.visible = true
	for button in chapter_buttons: button.visible = false
	_refresh_setting_buttons()
	_refresh_progress_buttons()

func show_story_chapters() -> void:
	mode = "chapter_select"
	_set_menu_visibility(true, false)
	title_label.text = "STORY RUNNER"
	detail_label.text = "FIVE CHAPTERS · CLAIM EACH REWARD TO UNLOCK THE NEXT"
	endless_card.visible = false
	story_card.visible = false
	open_world_card.visible = false
	primary_button.visible = false
	secondary_button.visible = true
	secondary_button.text = "← MAIN MENU"
	audio_button.visible = false
	character_button.visible = false
	ability_button.visible = false
	level_label.visible = false
	for index in range(chapter_buttons.size()):
		var unlocked := index <= saved_story_chapter + 1
		chapter_buttons[index].visible = true
		chapter_buttons[index].disabled = not unlocked
		chapter_buttons[index].text = "%s\n%s" % [CHAPTER_TITLES[index], "COMPLETED ✓" if index <= saved_story_chapter else ("PLAY CHAPTER" if unlocked else "LOCKED")]
		chapter_buttons[index].modulate = Color(1, 1, 1, 1) if unlocked else Color(0.55, 0.58, 0.62, 0.75)

func show_story_intro(chapter: int, distance_target: int, coin_target: int) -> void:
	var intros := [
		"Kabir's crew has blocked the old market road. Reach the safe-house and collect the route tokens.",
		"A message from Meera leads through the crowded old city. Find the marked route and keep moving.",
		"The monsoon has flooded the bypass. Escape the storm route and gather the signal tokens.",
		"An abandoned industrial corridor hides the final route clue. Cross the rail yard and secure the signal.",
		"The last route leads to the riverfront. Complete the final run and bring the crew home safely."
	]
	var safe_chapter := clampi(chapter, 0, mini(intros.size(), CHAPTER_TITLES.size()) - 1)
	active_chapter = safe_chapter
	mode = "story_intro"
	_set_menu_visibility(true, false)
	title_label.text = CHAPTER_TITLES[safe_chapter]
	detail_label.text = intros[safe_chapter] + "\nOBJECTIVE: %d m + %d COINS" % [distance_target, coin_target]
	endless_card.visible = false
	story_card.visible = false
	open_world_card.visible = false
	primary_button.visible = true
	primary_button.text = "BEGIN MISSION"
	secondary_button.visible = true
	secondary_button.text = "← CHAPTERS"
	audio_button.visible = false
	character_button.visible = false
	ability_button.visible = false
	level_label.visible = false
	for button in chapter_buttons: button.visible = false

func show_story_complete(chapter: int, coin_reward: int, xp_reward: int, secret_reward: bool) -> void:
	if chapter < 0 or chapter >= CHAPTER_TITLES.size():
		push_warning("Ignored story completion UI for invalid chapter: %d" % chapter)
		return
	active_chapter = chapter
	mode = "reward_claim"
	_set_menu_visibility(true, false)
	title_label.text = "CHAPTER COMPLETE!"
	detail_label.text = "%s\nMISSION CLEARED\n\n+%d COINS  ·  +%d XP\n%s\n\nRewards are pending. Claim once to bank them." % [CHAPTER_TITLES[chapter], coin_reward, xp_reward, "SECRET CACHE FOUND  ·  +100 COINS +50 XP +RELIC" if secret_reward else "STANDARD REWARD"]
	primary_button.visible = true
	primary_button.text = "CLAIM REWARDS"
	secondary_button.visible = true
	secondary_button.text = "MAIN MENU"
	audio_button.visible = false
	character_button.visible = false
	ability_button.visible = false
	level_label.visible = false
	for button in chapter_buttons: button.visible = false
	var tween := create_tween()
	title_label.scale = Vector2(0.86, 0.86)
	title_label.modulate = Color(1.0, 0.82, 0.35)
	tween.tween_property(title_label, "scale", Vector2.ONE, 0.32).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tween.parallel().tween_property(title_label, "modulate", Color.WHITE, 0.45)

func show_story_claimed(chapter: int, wallet: int, xp: int, level: int, collectibles: int) -> void:
	if chapter < 0 or chapter >= CHAPTER_TITLES.size():
		push_warning("Ignored story reward UI for invalid chapter: %d" % chapter)
		return
	saved_story_chapter = maxi(saved_story_chapter, chapter)
	mode = "story_claimed"
	_set_menu_visibility(true, false)
	title_label.text = "REWARDS CLAIMED!"
	var achievement_text := "None yet"
	if not achievement_ids.is_empty():
		achievement_text = ""
		for achievement_id in achievement_ids:
			if not achievement_text.is_empty():
				achievement_text += " · "
			achievement_text += achievement_id.replace("_", " ").to_upper()
	detail_label.text = "%s\nWallet: %d coins\nXP: %d  ·  LEVEL %d\nChapter relics earned: %d\nAchievements: %s\n\nProgress saved. This chapter reward cannot be claimed again." % [CHAPTER_TITLES[chapter], wallet, xp, level, collectibles, achievement_text]
	primary_button.visible = chapter < CHAPTER_TITLES.size() - 1
	primary_button.text = "NEXT CHAPTERS"
	secondary_button.visible = true
	secondary_button.text = "MAIN MENU"
	audio_button.visible = false
	character_button.visible = false
	ability_button.visible = false
	level_label.visible = false
	for button in chapter_buttons: button.visible = false

func show_story_failed(chapter: int, distance: int, coins: int) -> void:
	if chapter < 0 or chapter >= CHAPTER_TITLES.size():
		push_warning("Ignored story failure UI for invalid chapter: %d" % chapter)
		return
	active_chapter = chapter
	mode = "story_failed"
	_set_menu_visibility(true, false)
	title_label.text = "MISSION FAILED"
	detail_label.text = "%s\nDistance: %d m · Tokens: %d\nRetry this chapter to continue." % [CHAPTER_TITLES[chapter], distance, coins]
	primary_button.visible = true
	primary_button.text = "RETRY CHAPTER"
	secondary_button.visible = true
	secondary_button.text = "MAIN MENU"
	audio_button.visible = false
	character_button.visible = false
	ability_button.visible = false
	level_label.visible = false
	for button in chapter_buttons: button.visible = false

func show_menu(best: int = 0, wallet: int = 0) -> void:
	show_mode_selection(best, wallet, saved_story_chapter)

func show_pause() -> void:
	mode = "pause"
	_set_menu_visibility(true, false)
	title_label.text = "PAUSED"
	detail_label.text = "Your run is safely paused."
	endless_card.visible = false
	story_card.visible = false
	open_world_card.visible = false
	primary_button.visible = true
	primary_button.text = "RESUME"
	secondary_button.visible = true
	secondary_button.text = "MAIN MENU"
	audio_button.visible = true
	character_button.visible = false
	ability_button.visible = false
	level_label.visible = false
	for button in chapter_buttons: button.visible = false

func show_game_over(distance: int, best: int, coins: int, wallet: int) -> void:
	mode = "game_over"
	_set_menu_visibility(true, false)
	title_label.text = "RUN OVER"
	detail_label.text = "Distance: %d m\nRun coins: %d\nWallet: %d\nBest: %d m" % [distance, coins, wallet, best]
	endless_card.visible = false
	story_card.visible = false
	open_world_card.visible = false
	primary_button.visible = true
	primary_button.text = "RUN AGAIN"
	secondary_button.visible = true
	secondary_button.text = "MAIN MENU"
	audio_button.visible = true
	character_button.visible = true
	for button in chapter_buttons: button.visible = false

func show_running() -> void:
	mode = "running"
	overlay.visible = false
	pause_button.visible = true

func _set_menu_visibility(show_overlay: bool, show_pause: bool) -> void:
	overlay.visible = show_overlay
	pause_button.visible = show_pause

func apply_reward_progress(xp: int, level: int, skins: Array[String], abilities: Array[String], equipped: String, relics: int = 0, unlocked_achievements: Array[String] = []) -> void:
	current_xp = xp
	current_level = level
	unlocked_skins = skins.duplicate()
	unlocked_abilities = abilities.duplicate()
	equipped_ability = equipped
	total_relics = relics
	achievement_ids.assign(unlocked_achievements)
	_refresh_progress_buttons()

func _refresh_progress_buttons() -> void:
	if is_instance_valid(level_label):
		level_label.text = "LEVEL %d  ·  %d XP  ·  RELICS %d" % [current_level, current_xp, total_relics]
	if is_instance_valid(ability_button):
		ability_button.text = "ABILITY: %s  ·  TAP TO EQUIP" % equipped_ability.replace("_", " ").to_upper()

func _refresh_setting_buttons() -> void:
	secondary_button.text = "GRAPHICS: " + selected_quality.to_upper()
	var sound_text := "OFF" if audio_muted else "%d%%" % roundi(audio_volume * 100.0)
	audio_button.text = "SOUND: " + sound_text
	character_button.text = "RUNNER: " + selected_character.to_upper()
	if is_instance_valid(ability_button):
		ability_button.text = "ABILITY: " + equipped_ability.replace("_", " ").to_upper() + "  ·  TAP TO EQUIP"

func _on_primary() -> void:
	match mode:
		"story_intro": story_chapter_requested.emit(active_chapter)
		"reward_claim": reward_claim_requested.emit(active_chapter)
		"story_claimed": show_story_chapters()
		"story_failed": story_chapter_requested.emit(active_chapter)
		"pause": resume_requested.emit()
		"game_over": restart_requested.emit()

func _on_secondary() -> void:
	match mode:
		"mode_select":
			selected_quality = "medium" if selected_quality == "low" else ("high" if selected_quality == "medium" else "low")
			_refresh_setting_buttons()
			quality_changed.emit(selected_quality)
		"chapter_select": menu_requested.emit()
		"story_intro": show_story_chapters()
		"story_complete", "reward_claim", "story_claimed", "story_failed", "pause", "game_over": menu_requested.emit()
		"menu":
			selected_quality = "medium" if selected_quality == "low" else ("high" if selected_quality == "medium" else "low")
			_refresh_setting_buttons()
			quality_changed.emit(selected_quality)

func _on_chapter_pressed(chapter: int) -> void:
	active_chapter = chapter
	mode = "chapter_preview"
	story_preview_requested.emit(chapter)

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
	if unlocked_skins.is_empty():
		return
	var index := unlocked_skins.find(selected_character)
	selected_character = unlocked_skins[(index + 1) % unlocked_skins.size()]
	_refresh_setting_buttons()
	character_requested.emit(selected_character)

func _on_ability_pressed() -> void:
	if unlocked_abilities.is_empty():
		return
	var index := unlocked_abilities.find(equipped_ability)
	equipped_ability = unlocked_abilities[(index + 1) % unlocked_abilities.size()]
	_refresh_progress_buttons()
	ability_requested.emit(equipped_ability)
