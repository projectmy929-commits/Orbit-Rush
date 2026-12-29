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

const DIALOGUES := {
	"start": ["चलो खिलाड़ी, आज नया रिकॉर्ड बनाते हैं!", "लखनऊ तैयार है? दौड़ शुरू करते हैं!", "कमर कस लो, सफर अब शुरू हुआ!"],
	"crash": ["अरे भई, रास्ते में ये दीवार किसने रखी?", "ओहो! ये टक्कर किस खुशी में थी?", "जरा संभलकर, खिलाड़ी!", "सड़क ने तो आज परीक्षा ले ली!", "एक टक्कर से हिम्मत नहीं टूटती!", "अगली चाल हमारी होगी!", "ये obstacle बड़ा personal हो रहा है!", "चलो, फिर से rhythm पकड़ो!", "रास्ता कठिन है, इरादा नहीं!", "अरे जनाब, थोड़ा ध्यान भी दीजिए!", "टक्कर हुई है, कहानी खत्म नहीं!", "अबकी बार timing शानदार होगी!"],
	"coin": ["वाह! एक सिक्का और!", "कमाई जारी रखो, खिलाड़ी!", "अच्छा पकड़ा, नजर तेज है!"],
	"victory": ["वाह उस्ताद! मंजिल पर झंडा गाड़ दिया!", "कमाल कर दिया, ये जीत याद रहेगी!", "शानदार! अगला मुकाम तुम्हारा इंतजार कर रहा है!"]
}
var dialogue_last := {}
var dialogue_last_time := 0
var dialogue_enabled := true

func speak_dialogue(event: String) -> void:
	if not dialogue_enabled or muted or not DisplayServer.has_feature(DisplayServer.FEATURE_TEXT_TO_SPEECH):
		return
	var now := Time.get_ticks_msec()
	var cooldown := 11500 if event == "coin" else (3800 if event == "crash" else 2500)
	if now - dialogue_last_time < cooldown:
		return
	var lines: Array = DIALOGUES.get(event, [])
	if lines.is_empty():
		return
	var index := randi_range(0, lines.size() - 1)
	if lines.size() > 1 and index == int(dialogue_last.get(event, -1)):
		index = (index + 1) % lines.size()
	dialogue_last[event] = index
	dialogue_last_time = now
	DisplayServer.tts_speak(str(lines[index]), "", master_gain, 0.76, 0.92, 41, true)

func set_dialogue_enabled(value: bool) -> void:
	dialogue_enabled = value
	if not value and DisplayServer.has_feature(DisplayServer.FEATURE_TEXT_TO_SPEECH):
		DisplayServer.tts_stop()


func _ready() -> void:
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

func set_volume(value: float) -> void:
	master_gain = clampf(value, 0.0, 1.0)

func set_muted(value: bool) -> void:
	muted = value

func coin() -> void:
	_trigger_tone(880.0, 0.10)
	if randi() % 4 == 0:
		speak_dialogue("coin")

func jump() -> void:
	_trigger_tone(520.0, 0.08)

func slide() -> void:
	_trigger_tone(310.0, 0.07)

func collision() -> void:
	_trigger_tone(125.0, 0.32)
	speak_dialogue("crash")

func game_over() -> void:
	running = false
	_trigger_tone(165.0, 0.28)
	speak_dialogue("victory")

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
