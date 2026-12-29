extends Node
class_name RunnerAudio

var stream_player: AudioStreamPlayer
var playback: AudioStreamGeneratorPlayback
var sample_rate := 22050.0
var phase := 0.0
var tone_phase := 0.0
var tone_frequency := 440.0
var tone_remaining := 0.0
var tone_duration := 0.12
var running := false
var muted := false
var master_gain := 0.32
var dialogue_voice_id := ""
var dialogue_voice_language := ""

const DIALOGUES := {
	"start": ["चलो खिलाड़ी, आज नया रिकॉर्ड बनाते हैं!", "लखनऊ तैयार है? दौड़ शुरू करते हैं!", "कमर कस लो, सफर अब शुरू हुआ!"],
	"jump": ["ऊँची छलांग, बढ़िया!", "रास्ता ऊपर से साफ करो!", "अच्छी timing, आगे बढ़ो!"],
	"slide": ["नीचे झुको, रास्ता पार करो!", "फुर्ती से निकलो, खिलाड़ी!", "बढ़िया slide, चाल जारी रखो!"],
	"coin": ["वाह! एक सिक्का और!", "कमाई जारी रखो, खिलाड़ी!", "अच्छा पकड़ा, नजर तेज है!"],
	"chapter_complete": ["अध्याय पूरा! शानदार खेला!", "लखनऊ का ये रास्ता भी जीत लिया!", "कमाल! अगला अध्याय तुम्हारा इंतजार कर रहा है!"],
	"game_over": ["रन खत्म हुआ, हौसला नहीं!", "कोई बात नहीं, अगली दौड़ में बेहतर करेंगे!", "फिर से शुरुआत करेंगे, हिम्मत बनाए रखो!"],
	"victory": ["वाह उस्ताद! मंजिल पर झंडा गाड़ दिया!", "कमाल कर दिया, ये जीत याद रहेगी!", "शानदार! अगला मुकाम तुम्हारा इंतजार कर रहा है!"]
}
const DIALOGUE_COOLDOWNS_MS := {
	"start": 2500, "jump": 1800, "slide": 1800, "coin": 11500,
	"chapter_complete": 6000, "game_over": 5000, "victory": 6000
}
const MIN_DIALOGUE_GAP_MS := 1400
var dialogue_last := {}
var dialogue_last_time: Dictionary = {}
var dialogue_last_any_time := 0
var dialogue_enabled := true

func speak_dialogue(event: String) -> void:
	if not dialogue_enabled or muted or not DisplayServer.has_feature(DisplayServer.FEATURE_TEXT_TO_SPEECH) or dialogue_voice_id.is_empty():
		return
	var lines: Array = DIALOGUES.get(event, [])
	if lines.is_empty():
		return
	var now := Time.get_ticks_msec()
	var cooldown := int(DIALOGUE_COOLDOWNS_MS.get(event, 2500))
	var last_event_time := int(dialogue_last_time.get(event, -cooldown))
	if now - last_event_time < cooldown:
		return
	if dialogue_last_any_time > 0 and now - dialogue_last_any_time < MIN_DIALOGUE_GAP_MS:
		return
	var index := randi_range(0, lines.size() - 1)
	if lines.size() > 1 and index == int(dialogue_last.get(event, -1)):
		index = (index + 1) % lines.size()
	dialogue_last[event] = index
	dialogue_last_time[event] = now
	dialogue_last_any_time = now
	# Godot expects TTS volume in integer percent (0–100), unlike the 0–1
	# master-gain slider used by the generated AudioStream.
	DisplayServer.tts_speak(str(lines[index]), dialogue_voice_id, roundi(master_gain * 100.0), 0.76, 0.92, 41, true)

func set_dialogue_enabled(value: bool) -> void:
	dialogue_enabled = value
	if not value and DisplayServer.has_feature(DisplayServer.FEATURE_TEXT_TO_SPEECH):
		DisplayServer.tts_stop()


func _ready() -> void:
	# Only speak Hindi dialogue when the device actually provides a Hindi voice.
	# Never silently route Hindi text through an unrelated default-language voice.
	if DisplayServer.has_feature(DisplayServer.FEATURE_TEXT_TO_SPEECH):
		var hindi_voices := DisplayServer.tts_get_voices_for_language("hi")
		if not hindi_voices.is_empty():
			dialogue_voice_id = hindi_voices[0]
			dialogue_voice_language = "hi"
	var generator := AudioStreamGenerator.new()
	generator.mix_rate = int(sample_rate)
	generator.buffer_length = 0.35
	stream_player = AudioStreamPlayer.new()
	stream_player.stream = generator
	add_child(stream_player)
	stream_player.play()
	playback = stream_player.get_stream_playback() as AudioStreamGeneratorPlayback
	set_process(true)

func start_run() -> void:
	running = true
	speak_dialogue("start")
	if stream_player and not stream_player.playing:
		stream_player.play()

func pause_run() -> void:
	running = false
	if DisplayServer.has_feature(DisplayServer.FEATURE_TEXT_TO_SPEECH):
		DisplayServer.tts_stop()

func set_volume(value: float) -> void:
	master_gain = clampf(value, 0.0, 1.0)

func set_muted(value: bool) -> void:
	muted = value
	if muted and DisplayServer.has_feature(DisplayServer.FEATURE_TEXT_TO_SPEECH):
		DisplayServer.tts_stop()

func coin() -> void:
	_trigger_tone(880.0, 0.10)
	if randi() % 4 == 0:
		speak_dialogue("coin")

func jump() -> void:
	_trigger_tone(520.0, 0.08)
	speak_dialogue("jump")

func slide() -> void:
	_trigger_tone(310.0, 0.07)
	speak_dialogue("slide")

func collision() -> void:
	_trigger_tone(125.0, 0.32)

func game_over() -> void:
	running = false
	_trigger_tone(165.0, 0.28)
	speak_dialogue("game_over")

func get_audio_diagnostics() -> Dictionary:
	return {
		"streamReady": is_instance_valid(stream_player) and playback != null,
		"streamPlaying": is_instance_valid(stream_player) and stream_player.playing,
		"muted": muted,
		"volume": master_gain,
		"dialogueEnabled": dialogue_enabled,
		"ttsAvailable": DisplayServer.has_feature(DisplayServer.FEATURE_TEXT_TO_SPEECH),
		"ttsEnabledInProject": bool(ProjectSettings.get_setting("audio/general/text_to_speech", false)),
		"hindiVoiceAvailable": not dialogue_voice_id.is_empty(),
		"voiceLanguage": dialogue_voice_language,
		"ttsVolumePercent": roundi(master_gain * 100.0),
		"dialogueEvents": DIALOGUES.keys(),
		"dialogueCooldowns": DIALOGUE_COOLDOWNS_MS.duplicate(true),
		"toneFrequency": tone_frequency,
		"toneRemaining": tone_remaining,
		"lastDialogueTimes": dialogue_last_time.duplicate(true)
	}

func _trigger_tone(frequency: float, duration: float) -> void:
	tone_frequency = frequency
	tone_duration = duration
	tone_remaining = duration
	tone_phase = 0.0

func _process(_delta: float) -> void:
	if playback == null:
		return
	var frames := playback.get_frames_available()
	for index in range(frames):
		var sample := 0.0
		if running:
			var wind := sin(phase * TAU) * 0.012 + sin(phase * TAU * 0.37) * 0.006
			sample += wind
			phase = fposmod(phase + 110.0 / sample_rate, 1.0)
		if tone_remaining > 0.0:
			var envelope := clampf(tone_remaining / tone_duration, 0.0, 1.0)
			sample += sin(tone_phase * TAU) * 0.11 * envelope
			tone_phase = fposmod(tone_phase + tone_frequency / sample_rate, 1.0)
			tone_remaining = maxf(0.0, tone_remaining - 1.0 / sample_rate)
		sample *= master_gain if not muted else 0.0
		playback.push_frame(Vector2(sample, sample))
