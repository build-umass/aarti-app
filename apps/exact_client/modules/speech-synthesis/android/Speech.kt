package exact.local.speech_synthesis

import android.app.Activity
import android.app.Application
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import exact.android.ExactCallFailure
import exact.android.ExactModuleContext
import java.util.Locale
import java.util.UUID
import kotlin.coroutines.Continuation
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.coroutines.startCoroutine
import kotlin.coroutines.suspendCoroutine

private fun ExactModuleContext.reader() = service(Reader::class.java) { Reader() }

suspend fun speak(
    context: ExactModuleContext, text: String, lang: String, rate: Double?, queue: Boolean?,
    voice: String? = null, audioSession: SpeechAudioSession? = null
): SpeechUtteranceInfo {
    if (audioSession != null) {
        throw ExactCallFailure("invalidArgument", "Omit audioSession outside iOS.")
    }
    val reader = context.reader()
    return suspendCoroutine { reply ->
        reader.main.post { suspend { reader.speak(context, text, lang, rate, queue == true, voice.orEmpty()) }.startCoroutine(reply) }
    }
}

suspend fun enqueueSpeech(context: ExactModuleContext, text: String, lang: String, voice: String? = null) =
    speak(context, text, lang, null, true, voice)

// TextToSpeech cannot resume at the engine's playback position.
suspend fun pauseSpeech(context: ExactModuleContext, id: String) = false
suspend fun resumeSpeech(context: ExactModuleContext, id: String) = false

suspend fun speechSynthesisEnd(context: ExactModuleContext, utterance: String): SpeechSynthesisEnd {
    val reader = context.reader()
    return suspendCoroutine { reply -> reader.main.post { reader.end(utterance, reply) } }
}

suspend fun cancelSpeech(context: ExactModuleContext, id: String?) {
    val reader = context.reader()
    suspendCoroutine<Unit> { reply ->
        reader.main.post { reply.resumeWith(runCatching { reader.stop(id) }) }
    }
}

suspend fun speechSynthesisState(
    context: ExactModuleContext, emit: suspend (SpeechSynthesisState) -> Unit
): SpeechSynthesisState {
    val reader = context.reader()
    val subscription = Subscription()
    context.onStop { reader.main.post { reader.remove(subscription) } }
    var last: SpeechSynthesisState? = null
    while (true) {
        val previous = last
        last = suspendCoroutine<SpeechSynthesisState?> { next ->
            reader.main.post { reader.read(subscription, previous, next) }
        } ?: return last ?: reader.idle
        emit(last)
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
                val list = runCatching {
                    check(status == TextToSpeech.SUCCESS) { "Speech engine unavailable" }
                    val preferred = tts.defaultVoice?.name
                    tts.voices.orEmpty().sortedBy { it.name }.map {
                        SpeechSynthesisVoice(voiceURI = it.name, name = it.name, lang = it.locale.toLanguageTag(),
                            quality = "default", localService = !it.isNetworkConnectionRequired, default = it.name == preferred)
                    }
                }
                tts.shutdown()
                engine = null
                loading = null
                reply.resumeWith(list)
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

private class Subscription {
    var closed = false
    var waiting: Continuation<SpeechSynthesisState?>? = null
}

// Serialize engine callbacks, subscription changes and foreground requests on the main looper.
private class Reader : UtteranceProgressListener(), AutoCloseable {
    val main = Handler(Looper.getMainLooper())
    val idle = SpeechSynthesisState(paused = false, utterance = "", charIndex = 0.0, charLength = 0.0)
    private var engine: TextToSpeech? = null
    private var initializing = mutableListOf<Continuation<Int>>()
    private var closed = false
    private class Request(val text: String) {
        var began = false
        val waiting = mutableListOf<Continuation<SpeechSynthesisEnd>>()
    }
    private val pending = linkedMapOf<String, Request>()
    private val ends = ArrayDeque<SpeechSynthesisEnd>()
    private val readers = mutableSetOf<Subscription>()
    private var state = idle
        set(value) {
            if (field == value) return
            field = value
            for (sub in readers) {
                val next = sub.waiting ?: continue
                sub.waiting = null
                next.resume(value)
            }
        }

    fun read(sub: Subscription, last: SpeechSynthesisState?, next: Continuation<SpeechSynthesisState?>) {
        if (closed || sub.closed) return next.resume(null)
        readers.add(sub)
        if (last === state) sub.waiting = next else next.resume(state)
    }

    fun remove(sub: Subscription) {
        readers.remove(sub)
        sub.closed = true
        sub.waiting?.resume(null)
        sub.waiting = null
    }

    private fun onMain(action: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) action() else main.post(action)
    }

    fun end(id: String, reply: Continuation<SpeechSynthesisEnd>) {
        val end = ends.find { it.utterance == id }
        val request = pending[id]
        when {
            end != null -> reply.resume(end)
            request != null -> request.waiting.add(reply)
            else -> reply.resumeWithException(
                IllegalArgumentException("Pass the ID of one of the last utterances"))
        }
    }

    suspend fun speak(
        context: ExactModuleContext, input: String, lang: String, rate: Double?, queue: Boolean, uri: String
    ): SpeechUtteranceInfo {
        check(!closed)
        val app = checkNotNull(context.androidContext).applicationContext
        require(input.isNotEmpty() && lang.isNotEmpty())
        require((rate ?: 1.0) in 0.1..10.0) { "Choose a rate from 0.1 to 10" }
        if (!queue && initializing.isNotEmpty()) ready(TextToSpeech.ERROR)
        if (engine == null || initializing.isNotEmpty()) {
            val status = suspendCoroutine<Int> { reply ->
                if (engine == null) {
                    val batch = initializing
                    engine = TextToSpeech(app) { result ->
                        main.post { if (initializing === batch) ready(result) }
                    }
                }
                initializing.add(reply)
                context.onStop {
                    onMain {
                        if (initializing.remove(reply)) {
                            if (initializing.isEmpty()) ready(TextToSpeech.ERROR)
                            reply.resume(TextToSpeech.ERROR)
                        }
                    }
                }
            }
            check(status == TextToSpeech.SUCCESS && context.androidContext != null) { "Speech engine unavailable" }
        }
        val voice = checkNotNull(engine)
        check(voice.setOnUtteranceProgressListener(this) == TextToSpeech.SUCCESS)
        if (uri.isEmpty()) {
            check(voice.setLanguage(Locale.forLanguageTag(lang)) >= 0) { "Speech language unavailable" }
        } else {
            val selected = voice.voices?.find { it.name == uri }
            if (selected == null || voice.setVoice(selected) != TextToSpeech.SUCCESS) {
                throw ExactCallFailure("invalidArgument", "Choose an installed voice")
            }
        }
        // The engine keeps the last rate, so every request sets it. It takes the place of the rate
        // that the person chose in the settings, so start from that one. Zero is refused.
        val normal = Settings.Secure.getInt(app.contentResolver, Settings.Secure.TTS_DEFAULT_RATE, 100)
        val pace = maxOf(0.1, normal / 100.0 * (rate ?: 1.0))
        check(voice.setSpeechRate(pace.toFloat()) == TextToSpeech.SUCCESS)
        val id = UUID.randomUUID().toString()
        checkNotNull(context.androidContext) { "Speech request retired" }
        if (!queue) stop()
        val mode = if (queue) TextToSpeech.QUEUE_ADD else TextToSpeech.QUEUE_FLUSH
        check(voice.speak(input, mode, null, id) == TextToSpeech.SUCCESS)
        pending[id] = Request(input)
        return SpeechUtteranceInfo(id)
    }

    override fun onRangeStart(id: String, start: Int, end: Int, frame: Int) {
        main.post {
            val text = pending[id]?.text ?: return@post
            if (id == state.utterance && start >= 0 && end > start && end <= text.length &&
                !text[start].isLowSurrogate() && (end == text.length || !text[end].isLowSurrogate())) {
                state = SpeechSynthesisState(paused = false, utterance = id, charIndex = start.toDouble(), charLength = (end - start).toDouble())
            }
        }
    }

    // The names of the errors are those of the Web Speech API.
    override fun onStart(id: String) {
        main.post {
            val request = pending[id] ?: return@post
            if (request.began) return@post
            request.began = true
            state = idle.copy(utterance = id)
        }
    }
    override fun onDone(id: String) = ended(id, null)
    override fun onStop(id: String, interrupted: Boolean) =
        ended(id, if (interrupted) "interrupted" else "canceled")
    override fun onError(id: String) = ended(id, "synthesis-failed")
    override fun onError(id: String, code: Int) = ended(id, when (code) {
        TextToSpeech.ERROR_NETWORK, TextToSpeech.ERROR_NETWORK_TIMEOUT -> "network"
        TextToSpeech.ERROR_NOT_INSTALLED_YET -> "voice-unavailable"
        else -> "synthesis-failed"
    })

    private fun ended(id: String, error: String?) {
        main.post { finish(id, error) }
    }

    private fun finish(id: String, error: String?) {
        val request = pending.remove(id) ?: return
        val end = SpeechSynthesisEnd(utterance = id, error = error)
        if (ends.size == 32) ends.removeFirst()
        ends.addLast(end)
        if (pending.isEmpty()) state = idle
        request.waiting.forEach { it.resume(end) }
    }

    private fun shutdown() {
        engine?.shutdown()
        engine = null
    }

    private fun ready(status: Int) {
        val batch = initializing
        initializing = mutableListOf()
        batch.forEach { it.resume(status) }
        batch.clear()
        if (pending.isEmpty()) shutdown()
    }

    fun stop(id: String? = null) {
        if (id != null) {
            val active = state.utterance.takeIf { it in pending }
            val head = active ?: pending.entries.firstOrNull { !it.value.began }?.key
            if (id != head) return
        }
        if (initializing.isNotEmpty()) ready(TextToSpeech.ERROR)
        if (pending.isNotEmpty()) {
            for ((id, request) in pending.toList()) {
                finish(id, if (request.began) "interrupted" else "canceled")
            }
            engine?.stop()
        }
    }

    override fun close() = onMain {
        closed = true
        readers.toList().forEach(::remove)
        stop()
        shutdown()
    }
}
