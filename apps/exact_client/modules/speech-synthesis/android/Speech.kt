package exact.local.speech_synthesis

import android.app.Activity
import android.app.Application
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import exact.android.ExactCallFailure
import exact.android.ExactModuleContext
import java.util.UUID
import kotlin.concurrent.thread
import kotlin.coroutines.Continuation
import kotlin.coroutines.resume
import kotlin.coroutines.startCoroutine
import kotlin.coroutines.suspendCoroutine

private fun ExactModuleContext.reader() = service(Reader::class.java) { Reader() }

suspend fun speak(context: ExactModuleContext, text: String, lang: String, voice: String): SpeechUtteranceInfo {
    val reader = context.reader()
    return suspendCoroutine { reply ->
        reader.main.post { suspend { reader.speak(context, text, voice) }.startCoroutine(reply) }
    }
}

suspend fun speechSynthesisEnd(context: ExactModuleContext, utterance: String): SpeechSynthesisEnd {
    val reader = context.reader()
    return suspendCoroutine { reply -> reader.main.post { reader.end(utterance, reply) } }
}

suspend fun cancelSpeech(context: ExactModuleContext) {
    val reader = context.reader()
    suspendCoroutine<Unit> { reply ->
        reader.main.post { reply.resumeWith(runCatching { reader.stop() }) }
    }
}

suspend fun speechSynthesisVoices(
    context: ExactModuleContext, emit: suspend (List<SpeechSynthesisVoice>) -> Unit
): List<SpeechSynthesisVoice> {
    val activity = context.androidContext as Activity
    val main = Handler(Looper.getMainLooper())
    var last = emptyList<SpeechSynthesisVoice>()
    emit(last)
    val changes = VoiceChanges()
    main.post { activity.registerActivityLifecycleCallbacks(changes) }
    try {
        context.onStop { main.post { changes.stop() } }
        while (suspendCoroutine { next -> main.post { changes.waitForResume(next) } }) {
            val list = suspendCoroutine<List<SpeechSynthesisVoice>?> { reply ->
                main.post { changes.load(activity, main, reply) }
            } ?: break
            if (context.androidContext == null) break
            if (list != last) emit(list)
            last = list
        }
        return last
    } finally {
        main.post {
            changes.stop()
            activity.unregisterActivityLifecycleCallbacks(changes)
        }
    }
}

// Use a fresh connection on return from Settings. Stopping narration must not cancel this lookup.
private class VoiceChanges : Application.ActivityLifecycleCallbacks {
    private var stopped = false
    private var dirty = true
    private var waiting: Continuation<Boolean>? = null
    private var loading: Continuation<List<SpeechSynthesisVoice>?>? = null
    private var engine: TextToSpeech? = null

    fun waitForResume(next: Continuation<Boolean>) {
        if (stopped || dirty) {
            dirty = false
            next.resume(!stopped)
        } else waiting = next
    }

    fun load(activity: Activity, main: Handler, reply: Continuation<List<SpeechSynthesisVoice>?>) {
        if (stopped) return reply.resume(null)
        loading = reply
        engine = TextToSpeech(activity.applicationContext) { status ->
            main.post {
                if (loading !== reply) return@post
                val tts = engine ?: return@post
                // Listing the voices waits for the engine's process, which is too slow for the main thread.
                thread {
                    val list = runCatching {
                        check(status == TextToSpeech.SUCCESS) { "Speech engine unavailable" }
                        tts.voices.orEmpty().sortedBy { it.name }.map {
                            SpeechSynthesisVoice(voiceURI = it.name, lang = it.locale.toLanguageTag(),
                                localService = !it.isNetworkConnectionRequired)
                        }
                    }
                    main.post {
                        if (loading !== reply) return@post
                        tts.shutdown()
                        engine = null
                        loading = null
                        reply.resumeWith(list)
                    }
                }
            }
        }
    }

    fun stop() {
        stopped = true
        engine?.shutdown()
        engine = null
        val load = loading
        val next = waiting
        loading = null
        waiting = null
        load?.resume(null)
        next?.resume(false)
    }

    override fun onActivityResumed(activity: Activity) {
        if (stopped) return
        val next = waiting
        waiting = null
        dirty = next == null
        next?.resume(true)
    }
    override fun onActivityCreated(activity: Activity, state: Bundle?) {}
    override fun onActivityStarted(activity: Activity) {}
    override fun onActivityPaused(activity: Activity) {}
    override fun onActivityStopped(activity: Activity) {}
    override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) {}
    override fun onActivityDestroyed(activity: Activity) {}
}

// Serialize engine callbacks and foreground requests on the main looper.
private class Reader : UtteranceProgressListener(), AutoCloseable {
    val main = Handler(Looper.getMainLooper())
    private var engine: TextToSpeech? = null
    private var starting: Continuation<Int>? = null
    private var closed = false
    private var current: String? = null
    // The last text read to its end, for a caller that asks later.
    private var finished: String? = null
    private val waiting = mutableListOf<Continuation<SpeechSynthesisEnd>>()

    private fun onMain(action: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) action() else main.post(action)
    }

    fun end(id: String, reply: Continuation<SpeechSynthesisEnd>) {
        if (id == current) waiting.add(reply)
        else reply.resume(SpeechSynthesisEnd(utterance = id, error = if (id == finished) null else "interrupted"))
    }

    suspend fun speak(context: ExactModuleContext, text: String, uri: String): SpeechUtteranceInfo {
        check(!closed)
        val app = checkNotNull(context.androidContext).applicationContext
        stop()
        if (engine == null) {
            val status = suspendCoroutine<Int> { reply ->
                starting = reply
                engine = TextToSpeech(app) { result -> main.post { started(reply, result) } }
                context.onStop { onMain { started(reply, TextToSpeech.ERROR) } }
            }
            check(status == TextToSpeech.SUCCESS && context.androidContext != null) { "Speech engine unavailable" }
        }
        val voice = checkNotNull(engine)
        check(voice.setOnUtteranceProgressListener(this) == TextToSpeech.SUCCESS)
        val selected = voice.voices?.find { it.name == uri }
        if (selected == null || voice.setVoice(selected) != TextToSpeech.SUCCESS) {
            throw ExactCallFailure("invalidArgument", "Choose an installed voice")
        }
        val id = UUID.randomUUID().toString()
        checkNotNull(context.androidContext) { "Speech request retired" }
        check(voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) == TextToSpeech.SUCCESS)
        current = id
        return SpeechUtteranceInfo(id)
    }

    // Only the request that waits for the engine can start it, once.
    private fun started(reply: Continuation<Int>, status: Int) {
        if (starting !== reply) return
        starting = null
        if (status != TextToSpeech.SUCCESS) shutdown()
        reply.resume(status)
    }

    override fun onStart(id: String) {}
    override fun onDone(id: String) = ended(id, null)
    override fun onStop(id: String, interrupted: Boolean) = ended(id, "interrupted")
    override fun onError(id: String) = ended(id, "synthesis-failed")

    private fun ended(id: String, error: String?) {
        main.post { finish(id, error) }
    }

    private fun finish(id: String, error: String?) {
        if (id != current) return
        current = null
        if (error == null) finished = id
        val callers = waiting.toList()
        waiting.clear()
        callers.forEach { it.resume(SpeechSynthesisEnd(utterance = id, error = error)) }
    }

    private fun shutdown() {
        engine?.shutdown()
        engine = null
    }

    fun stop() {
        starting?.let { started(it, TextToSpeech.ERROR) }
        current?.let {
            finish(it, "interrupted")
            engine?.stop()
        }
    }

    override fun close() = onMain {
        closed = true
        stop()
        shutdown()
    }
}
