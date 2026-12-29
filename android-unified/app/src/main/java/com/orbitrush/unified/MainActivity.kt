package com.orbitrush.unified

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import java.io.ByteArrayInputStream
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.webkit.WebViewAssetLoader
import org.godotengine.godot.Godot
import org.godotengine.godot.GodotFragment
import org.godotengine.godot.GodotHost
import org.godotengine.godot.plugin.GodotPlugin

class MainActivity : AppCompatActivity(), GodotHost {
    private lateinit var root: LinearLayout
    private var webView: WebView? = null
    private var godotFragment: GodotFragment? = null
    private var activeGame: String? = null
    private val prefs by lazy { getSharedPreferences("orbit_launcher", MODE_PRIVATE) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        showLauncher()
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when (activeGame) {
                    "web" -> {
                        val web = webView
                        if (web != null && web.canGoBack()) web.goBack() else returnToLauncher()
                    }
                    "native" -> returnToLauncher()
                    else -> finish()
                }
            }
        })
    }

    private fun makeRoot(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER
        setPadding(28, 36, 28, 36)
        setBackgroundColor(Color.rgb(5, 10, 28))
        layoutParams = ViewGroup.LayoutParams(-1, -1)
    }

    private fun label(text: String, size: Float, color: Int, bold: Boolean = false) =
        TextView(this).apply {
            this.text = text
            textSize = size
            setTextColor(color)
            gravity = Gravity.CENTER
            if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
            setPadding(8, 12, 8, 12)
        }

    private fun actionButton(text: String, onClick: () -> Unit) = Button(this).apply {
        this.text = text
        textSize = 17f
        isAllCaps = false
        setOnClickListener { onClick() }
        layoutParams = LinearLayout.LayoutParams(-1, 60).apply { setMargins(0, 10, 0, 10) }
    }

    private fun showLauncher() {
        activeGame = null
        webView?.onPause()
        webView?.visibility = View.GONE
        root = makeRoot()
        root.addView(label("ORBIT RUSH", 34f, Color.WHITE, true))
        root.addView(label("CHOOSE YOUR RUN", 13f, Color.rgb(80, 205, 255), true))
        root.addView(actionButton("NATIVE GAME  ·  GODOT 3D") { launchNative() })
        root.addView(actionButton("WEB GAME  ·  THREE.JS") { launchWeb() })
        root.addView(actionButton("RESUME LAST GAME") {
            when (prefs.getString("last_game", "native")) {
                "web" -> launchWeb()
                else -> launchNative()
            }
        })
        root.addView(label("One app • Two game editions • Offline-ready", 12f, Color.LTGRAY))
        setContentView(root)
    }

    private fun launchNative() {
        activeGame = "native"
        prefs.edit().putString("last_game", "native").apply()
        webView?.visibility = View.GONE
        val existing = supportFragmentManager.findFragmentByTag("orbit-godot") as? GodotFragment
        if (existing != null) {
            godotFragment = existing
            setContentView(existing.view ?: View(this))
            return
        }
        val fragment = GodotFragment()
        godotFragment = fragment
        supportFragmentManager.beginTransaction()
            .replace(android.R.id.content, fragment, "orbit-godot")
            .commitNow()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun launchWeb() {
        activeGame = "web"
        prefs.edit().putString("last_game", "web").apply()
        godotFragment?.let {
            supportFragmentManager.beginTransaction().remove(it).commitNow()
            godotFragment = null
        }
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        val web = webView ?: WebView(this).also { created ->
            created.settings.javaScriptEnabled = true
            created.settings.domStorageEnabled = true
            created.settings.allowFileAccess = false
            created.settings.allowContentAccess = false
            created.settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
            android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(created, false)
            created.webViewClient = object : android.webkit.WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    if (request.url.host != "appassets.androidplatform.net") {
                        return WebResourceResponse("text/plain", "UTF-8", ByteArrayInputStream(ByteArray(0)))
                    }
                    return loader.shouldInterceptRequest(request.url)
                }
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                    request.url.host != "appassets.androidplatform.net"
            }
            webView = created
        }
        setContentView(web)
        web.visibility = View.VISIBLE
        web.onResume()
        web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")
    }

    private fun returnToLauncher() {
        if (activeGame == "native") {
            godotFragment?.let {
                supportFragmentManager.beginTransaction().remove(it).commitNow()
                godotFragment = null
            }
        }
        activeGame = null
        showLauncher()
    }

    override fun onPause() {
        webView?.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (activeGame == "web") webView?.onResume()
    }

    override fun onDestroy() {
        webView?.apply {
            stopLoading()
            loadUrl("about:blank")
            destroy()
        }
        webView = null
        super.onDestroy()
    }

    override fun getActivity() = this
    override fun getGodot(): Godot? = godotFragment?.godot
    override fun getHostPlugins(godot: Godot): Set<GodotPlugin> = emptySet()
}
