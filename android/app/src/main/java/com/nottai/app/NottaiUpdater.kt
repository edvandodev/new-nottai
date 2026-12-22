package com.nottai.app

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import com.getcapacitor.*
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.io.File
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection

@CapacitorPlugin(name = "NottaiUpdater")
class NottaiUpdater : Plugin() {
    private val worker = Executors.newSingleThreadExecutor()
    private val repo = "edvandodev/new-nottai"
    private val apk get() = File(context.cacheDir, "nottai-update.apk")
    private data class Release(val code: Long, val url: String, val hash: String, val size: Long)
    private var release: Release? = null

    override fun handleOnDestroy() {
        worker.shutdownNow()
        super.handleOnDestroy()
    }

    private fun runTask(call: PluginCall, task: () -> JSObject) {
        worker.execute {
            try {
                call.resolve(task())
            } catch (e: Exception) {
                call.reject(if (e is IllegalArgumentException) e.message
                    else "Falha ao acessar a atualização. Confira a internet e tente novamente.")
            }
        }
    }

    private fun connection(url: String) = (URL(url).openConnection() as HttpsURLConnection).apply {
        connectTimeout = 15000
        readTimeout = 30000
        useCaches = false
        setRequestProperty("User-Agent", "Nottai-Android")
    }

    @PluginMethod
    fun checkUpdate(call: PluginCall) = runTask(call) {
        release = null
        val installed = context.packageManager.getPackageInfo(context.packageName, 0)
        val result = JSObject()
        val request = connection("https://api.github.com/repos/$repo/releases/latest")
        val data = try {
            if (request.responseCode == 404) return@runTask result
            require(request.responseCode == 200) { "GitHub indisponível. Tente novamente mais tarde." }
            JSONObject(request.inputStream.bufferedReader().use { it.readText() })
        } finally {
            request.disconnect()
        }
        if (data.optBoolean("draft") || data.optBoolean("prerelease")) return@runTask result
        val assets = data.getJSONArray("assets")
        val pattern = Regex("Nottai-([0-9]+)[.]apk", RegexOption.IGNORE_CASE)
        val asset = (0 until assets.length()).map { assets.getJSONObject(it) }
            .singleOrNull { pattern.matches(it.getString("name")) }
        require(asset != null) { "A versão publicada não tem um APK compatível." }
        val code = pattern.matchEntire(asset.getString("name"))!!.groupValues[1].toLong()
        if (code <= PackageInfoCompat.getLongVersionCode(installed)) return@runTask result
        val url = asset.getString("browser_download_url")
        val digest = asset.optString("digest")
        val size = asset.getLong("size")
        require(url.startsWith("https://github.com/$repo/releases/download/") &&
            digest.matches(Regex("sha256:[a-f0-9]{64}")) && size in 1L..268435456L) {
            "Não foi possível validar o arquivo publicado."
        }
        release = Release(code, url, digest.removePrefix("sha256:"), size)
        result.put("version", data.getString("tag_name"))
        result.put("size", size)
        result
    }

    @Suppress("DEPRECATION")
    private fun validate(file: File, update: Release) {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().buffered().use { input ->
            val buffer = ByteArray(65536)
            while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                digest.update(buffer, 0, count)
            }
        }
        require(file.length() == update.size && digest.digest().joinToString("") { "%02x".format(it) } == update.hash) {
            "Arquivo incompleto ou alterado. Baixe novamente."
        }
        val pm = context.packageManager
        val installed = pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES)
        val next = pm.getPackageArchiveInfo(file.path, PackageManager.GET_SIGNATURES)
        require(next != null && next.packageName == context.packageName &&
            PackageInfoCompat.getLongVersionCode(next) == update.code &&
            update.code > PackageInfoCompat.getLongVersionCode(installed) &&
            !installed.signatures.isNullOrEmpty() && installed.signatures.contentEquals(next.signatures)) {
            "O APK não corresponde ao Nottai instalado, à versão anunciada ou à assinatura original."
        }
    }

    @PluginMethod
    fun download(call: PluginCall) = runTask(call) {
        val update = requireNotNull(release) { "Verifique as atualizações novamente." }
        val request = connection(update.url)
        val temp = File(context.cacheDir, "nottai-download.apk")
        try {
            require(request.responseCode == 200) { "Download indisponível." }
            request.inputStream.use { input ->
                temp.outputStream().use { output ->
                    val buffer = ByteArray(65536)
                    var total = 0L
                    var last = -1L
                    while (true) {
                        val n = input.read(buffer)
                        if (n < 0) break
                        total += n
                        require(total <= update.size) { "Tamanho de arquivo inválido." }
                        output.write(buffer, 0, n)
                        val percent = total * 100 / update.size
                        if (percent != last) {
                            notifyListeners("progress", JSObject().put("percent", percent.toInt()))
                            last = percent
                        }
                    }
                }
            }
            validate(temp, update)
            require(temp.renameTo(apk)) { "Não foi possível salvar o APK." }
            JSObject()
        } finally {
            request.disconnect()
            temp.delete()
        }
    }

    @PluginMethod
    fun install(call: PluginCall) = runTask(call) {
        val update = requireNotNull(release) { "Verifique as atualizações novamente." }
        require(apk.exists()) { "Baixe a atualização novamente." }
        validate(apk, update)
        val permission = Build.VERSION.SDK_INT >= 26 && !context.packageManager.canRequestPackageInstalls()
        val intent = if (permission) {
            Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + context.packageName))
        } else {
            val uri = FileProvider.getUriForFile(context, context.packageName + ".fileprovider", apk)
            Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        try {
            activity.startActivity(intent)
        } catch (e: Exception) {
            throw IllegalArgumentException("Não foi possível abrir o instalador do Android.")
        }
        JSObject().put("permission", permission)
    }
}
