package com.lone121212.vrmviewer

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.ByteArrayOutputStream

class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private var pageReady = false
    private var pendingModelUri: Uri? = null

    private val openDocument = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == RESULT_OK) {
            result.data?.data?.let { loadSelectedModel(it) }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(android.graphics.Color.rgb(9, 11, 18))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.setSupportZoom(false)
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest
                ) = assetLoader.shouldInterceptRequest(request.url)

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    pageReady = true
                    pendingModelUri?.let { uri ->
                        pendingModelUri = null
                        loadSelectedModel(uri)
                    }
                }
            }
            addJavascriptInterface(NativeBridge(), "Native")
        }

        setContentView(webView)
        webView.loadUrl("https://appassets.androidplatform.net/assets/viewer/index.html")
        handleIncomingIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingIntent(intent)
    }

    private fun handleIncomingIntent(intent: Intent?) {
        if (intent?.action == Intent.ACTION_VIEW) {
            intent.data?.let { uri ->
                if (pageReady) loadSelectedModel(uri) else pendingModelUri = uri
            }
        }
    }

    private inner class NativeBridge {
        @JavascriptInterface
        fun openModelPicker() {
            runOnUiThread {
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(
                        Intent.EXTRA_MIME_TYPES,
                        arrayOf("model/gltf-binary", "application/octet-stream", "application/zip")
                    )
                }
                openDocument.launch(intent)
            }
        }
    }

    private fun loadSelectedModel(uri: Uri) {
        Thread {
            try {
                val displayName = contentResolver.query(
                    uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null
                )?.use { cursor ->
                    val index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (cursor.moveToFirst() && index >= 0) cursor.getString(index) else null
                } ?: "VRM Avatar"
                require(displayName.lowercase().endsWith(".vrm")) {
                    "Please select a .vrm file"
                }

                val input = contentResolver.openInputStream(uri)
                    ?: error("Cannot open selected file")
                val output = ByteArrayOutputStream()
                input.use { stream ->
                    val buffer = ByteArray(64 * 1024)
                    var total = 0L
                    while (true) {
                        val count = stream.read(buffer)
                        if (count < 0) break
                        total += count
                        require(total <= 50L * 1024L * 1024L) {
                            "Model is larger than 50 MB"
                        }
                        output.write(buffer, 0, count)
                    }
                }

                val base64 = Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
                val safeName = JSONObject.quote(displayName)
                runOnUiThread {
                    if (pageReady) {
                        webView.evaluateJavascript(
                            "window.setSelectedModelName($safeName);window.loadVrmFromBase64('$base64')",
                            null
                        )
                    } else {
                        pendingModelUri = uri
                    }
                }
            } catch (error: Exception) {
                runOnUiThread {
                    Toast.makeText(
                        this,
                        error.message ?: "Could not read model",
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
        }.start()
    }

    @Deprecated("Deprecated in Android")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            webView.loadUrl("about:blank")
            webView.destroy()
        }
        super.onDestroy()
    }
}
