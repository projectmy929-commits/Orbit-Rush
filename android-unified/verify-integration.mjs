import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const manifest = read('./app/src/main/AndroidManifest.xml');
const gradle = read('./app/build.gradle');
const activity = read('./app/src/main/java/com/orbitrush/unified/MainActivity.kt');
const preset = fs.readFileSync(new URL('../godot/export_presets.cfg', import.meta.url), 'utf8');

assert.equal((manifest.match(/android.intent.action.MAIN/g) || []).length, 1, 'Unified app must expose exactly one launcher activity');
assert.match(gradle, /applicationId\s+'com\.orbitrush\.unified'/, 'Unified package ID must be explicit');
assert.match(gradle, /org\\.godotengine:godot:4\\.8\\.0\\.stable/, 'Godot Android library dependency must be pinned to project engine version');
assert.match(activity, /GodotFragment/, 'Native game must use embedded GodotFragment');
assert.match(activity, /WebViewAssetLoader/, 'Web game must be served from bundled Android assets');
assert.match(activity, /appassets\.androidplatform\.net/, 'Web game must use local appassets origin');
assert.match(activity, /request\.url\.host != "appassets\.androidplatform\.net"/, 'External WebView requests must be blocked');
assert.match(activity, /putString\("last_game"/, 'Launcher must persist last selected game');
assert.match(preset, /name="Android AAR"/, 'Godot AAR export preset must exist');
assert.match(preset, /gradle_build\/export_format=2/, 'Godot export must produce an AAR');
assert.match(preset, /gradle_build\/min_sdk="24"/, 'Godot AAR minimum SDK must meet Godot 4.8 requirements');
assert.match(preset, /package\/unique_name="com\.orbitrush\.unified"/, 'Godot AAR package namespace must match host package');
console.log('UNIFIED ANDROID STATIC INTEGRATION PASS');
