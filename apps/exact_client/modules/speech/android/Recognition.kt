package exact.local.speech

import android.Manifest.permission.RECORD_AUDIO
import android.app.Activity
import android.app.Application
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import exact.android.ExactMicrophone
import exact.android.ExactModuleContext
import kotlin.coroutines.Continuation
import kotlin.coroutines.resume
import kotlin.coroutines.suspendCoroutine

private fun ExactModuleContext.speech() = service(Speech::class.java) {
    Speech(service(ExactMicrophone::class.java) { ExactMicrophone() })
}

// A present call and its permission reply both run on the main looper.
suspend fun startListening(context: ExactModuleContext, locale: String): Boolean {
    return context.speech().start(context, locale)
}

suspend fun stopListening(context: ExactModuleContext): String {
    val speech = context.speech()
    return suspendCoroutine { reply -> speech.main.post { speech.stop(reply) } }
}

private class Speech(private val input: ExactMicrophone) : AutoCloseable {
    val main = Handler(Looper.getMainLooper())
    private var pending: ExactModuleContext? = null
    private var current: Take? = null
    private var words = ""
    private val stops = mutableListOf<Continuation<String>>()

    suspend fun start(context: ExactModuleContext, locale: String): Boolean {
        val activity = context.androidContext as? Activity ?: return false
        if (pending != null || current != null || !input.acquire(this)) return false
        pending = context
        words = ""
        try {
            val local = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(activity)
            // Aarti: never the system recogniser, which may send the sound to its provider.
            if (!local) return false
            if (!context.requestPermission(RECORD_AUDIO) || pending !== context ||
                context.androidContext == null || !context.resumed) return false

            val engine = if (local) SpeechRecognizer.createOnDeviceSpeechRecognizer(activity)
                else SpeechRecognizer.createSpeechRecognizer(activity)
            val take = Take(activity, engine)
            current = take
            activity.registerActivityLifecycleCallbacks(take)
            engine.setRecognitionListener(take)
            engine.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true))
            return true
        } catch (_: RuntimeException) {
            if (pending === context) current?.finish()
            return false
        } finally {
            if (pending === context) endRequest()
        }
    }

    private fun endRequest() {
        pending = null
        if (current == null) input.release(this)
    }

    fun stop(reply: Continuation<String>) {
        endRequest()
        val take = current ?: return reply.resume(words)
        stops.add(reply)
        if (stops.size == 1) {
            main.postDelayed(take.timeout, 5000)
            runCatching { take.engine.stopListening() }.onFailure { take.finish() }
        }
    }

    override fun close() {
        if (Looper.myLooper() != Looper.getMainLooper()) {
            main.post { close() }
            return
        }
        endRequest()
        current?.finish()
    }

    // Each recognizer keeps its own listener even if callbacks arrive after destroy.
    private inner class Take(val activity: Activity, val engine: SpeechRecognizer) :
        RecognitionListener, Application.ActivityLifecycleCallbacks {
        val timeout = Runnable { finish() }

        fun finish() {
            if (current !== this) return
            current = null
            main.removeCallbacks(timeout)
            activity.unregisterActivityLifecycleCallbacks(this)
            engine.destroy()
            input.release(this@Speech)
            val waiting = stops.toList()
            stops.clear()
            val result = words
            waiting.forEach { it.resume(result) }
        }

        override fun onPartialResults(results: Bundle?) {
            if (current !== this) return
            results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let { words = it }
        }

        override fun onResults(results: Bundle?) {
            onPartialResults(results)
            finish()
        }

        override fun onError(error: Int) = finish()
        override fun onReadyForSpeech(params: Bundle?) {}
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() {}
        override fun onEvent(eventType: Int, params: Bundle?) {}

        override fun onActivityPaused(activity: Activity) = finish()
        override fun onActivityDestroyed(activity: Activity) = finish()
        override fun onActivityCreated(activity: Activity, state: Bundle?) {}
        override fun onActivityStarted(activity: Activity) {}
        override fun onActivityResumed(activity: Activity) {}
        override fun onActivityStopped(activity: Activity) = finish()
        override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) {}
    }
}
