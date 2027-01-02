package exact.local.speech_synthesis

import android.app.Activity
import android.app.Application
import android.content.Context
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import exact.android.ExactCallFailure
import exact.android.ExactModuleContext
import java.util.UUID
import java.util.concurrent.CompletableFuture
import kotlin.concurrent.thread
import kotlin.coroutines.resume
import kotlin.coroutines.startCoroutine
import kotlin.coroutines.suspendCoroutine

// Engine callbacks and requests all take their turn on the main looper.
private val main = Handler(Looper.getMainLooper())

private suspend fun <T> onMain(action: suspend () -> T): T =
    suspendCoroutine { reply -> main.post { action.startCoroutine(reply) } }

private suspend fun <T> CompletableFuture<T>.await(): T = suspendCoroutine { reply -> thenAccept(reply::resume) }

private fun ExactModuleContext.reader() = service(Reader::class.java) { Reader() }

suspend fun speak(context: ExactModuleContext, text: String, lang: String, voice: String): SpeechUtteranceInfo {
    val reader = context.reader()
    return onMain { reader.speak(context, text, voice) }
}

suspend fun speechSynthesisEnd(context: ExactModuleContext, utterance: String): SpeechSynthesisEnd {
    val reader = context.reader()
    return onMain { reader.end(utterance) }
}

suspend fun cancelSpeech(context: ExactModuleContext) {
    val reader = context.reader()
    onMain { reader.stop() }
}

suspend fun speechSynthesisVoices(
    context: ExactModuleContext, emit: suspend (List<SpeechSynthesisVoice>) -> Unit
): List<SpeechSynthesisVoice> {
    val activity = context.androidContext as Activity
    val returns = Returns()
    main.post { activity.registerActivityLifecycleCallbacks(returns) }
    context.onStop { main.post { activity.unregisterActivityLifecycleCallbacks(returns) } }
    var last = emptyList<SpeechSynthesisVoice>()
    emit(last)
    while (true) {
        // Made before the lookup, so that a return during it counts.
        val back = CompletableFuture<Unit>()
        returns.next = back
        val list = installedVoices(activity.applicationContext)
        if (list != last) emit(list)
        last = list
        back.await()
    }
}

/** Starts the phone's speech engine, or fails if it has none. */
private suspend fun connect(app: Context): TextToSpeech = suspendCoroutine { reply ->
    main.post {
        lateinit var engine: TextToSpeech
        engine = TextToSpeech(app) { status ->
            // Android can call this before the constructor returns.
            main.post {
                if (status != TextToSpeech.SUCCESS) engine.shutdown()
                reply.resumeWith(runCatching {
                    check(status == TextToSpeech.SUCCESS) { "Speech engine unavailable" }
                    engine
                })
            }
        }
    }
}

// A fresh connection, because the person can have changed the engine in Settings.
private suspend fun installedVoices(app: Context): List<SpeechSynthesisVoice> {
    val engine = connect(app)
    return suspendCoroutine { reply ->
        // Listing the voices waits for the engine's process, which is too slow for the main thread.
        thread {
            val list = runCatching {
                engine.voices.orEmpty().sortedBy { it.name }.map {
                    SpeechSynthesisVoice(voiceURI = it.name, lang = it.locale.toLanguageTag(),
                        localService = !it.isNetworkConnectionRequired)
                }
            }
            main.post {
                engine.shutdown()
                reply.resumeWith(list)
            }
        }
    }
}

/** Completes `next` when the person returns to the app. */
private class Returns : Application.ActivityLifecycleCallbacks {
    @Volatile var next = CompletableFuture<Unit>()

    override fun onActivityResumed(activity: Activity) {
        next.complete(Unit)
    }
    override fun onActivityCreated(activity: Activity, state: Bundle?) {}
    override fun onActivityStarted(activity: Activity) {}
    override fun onActivityPaused(activity: Activity) {}
    override fun onActivityStopped(activity: Activity) {}
    override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) {}
    override fun onActivityDestroyed(activity: Activity) {}
}

private class Reader : UtteranceProgressListener(), AutoCloseable {
    private sealed interface State {
        data object Silent : State
        /** Waiting for the engine. Each request has its own object. */
        class Starting : State
        /** Kept after its end, for a caller that asks later. */
        class Reading(val id: String) : State {
            val end = CompletableFuture<SpeechSynthesisEnd>()

            fun end(error: String?) = end.complete(SpeechSynthesisEnd(utterance = id, error = error))
        }
    }

    private var state: State = State.Silent
    private var engine: TextToSpeech? = null

    private fun reading(id: String) = (state as? State.Reading)?.takeIf { it.id == id }

    suspend fun end(id: String): SpeechSynthesisEnd =
        reading(id)?.end?.await() ?: SpeechSynthesisEnd(utterance = id, error = "interrupted")

    suspend fun speak(context: ExactModuleContext, text: String, uri: String): SpeechUtteranceInfo {
        val app = checkNotNull(context.androidContext).applicationContext
        stop()
        val request = State.Starting()
        state = request
        val voice = engine ?: connect(app).also {
            if (state !== request) {
                it.shutdown()
                error("Another request took over")
            }
            engine = it
        }
        check(voice.setOnUtteranceProgressListener(this) == TextToSpeech.SUCCESS)
        val selected = voice.voices?.find { it.name == uri }
        if (selected == null || voice.setVoice(selected) != TextToSpeech.SUCCESS) {
            throw ExactCallFailure("invalidArgument", "Choose an installed voice")
        }
        val id = UUID.randomUUID().toString()
        checkNotNull(context.androidContext) { "Speech request retired" }
        check(voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) == TextToSpeech.SUCCESS)
        state = State.Reading(id)
        return SpeechUtteranceInfo(id)
    }

    override fun onStart(id: String) {}
    override fun onDone(id: String) = ended(id, null)
    override fun onStop(id: String, interrupted: Boolean) = ended(id, "interrupted")
    override fun onError(id: String) = ended(id, "synthesis-failed")

    private fun ended(id: String, error: String?) {
        main.post { reading(id)?.end(error) }
    }

    fun stop() {
        val now = state
        state = State.Silent
        if (now is State.Reading) {
            now.end("interrupted")
            engine?.stop()
        }
    }

    override fun close() {
        main.post {
            stop()
            engine?.shutdown()
            engine = null
        }
    }
}
