export function implementation(context, host = globalThis) {
  const voice = host.speechSynthesis;
  const unavailable = "Speech requires a voice, text and language";
  const readers = new Set();
  const listeners = new Set();
  let voices;
  function refresh() {
    voices = voice.getVoices().map(v => ({
      voiceURI: v.voiceURI, name: v.name, lang: v.lang, quality: "default",
      localService: v.localService, default: v.default,
    }));
    for (const listener of listeners) listener.notify();
  }
  // How the last utterances end, for a caller that asks later. The names of the errors are those
  // of the Web Speech API.
  const ends = new Map();
  const pending = new Map();
  let serial = 0;
  let state = {utterance: "", charIndex: 0, charLength: 0, paused: false};

  function publish(utterance, charIndex = 0, charLength = 0, paused = false) {
    if (state.utterance === utterance && state.charIndex === charIndex &&
        state.charLength === charLength && state.paused === paused) return;
    state = {utterance, charIndex, charLength, paused};
    for (const reader of readers) reader.notify();
  }

  function finish(id, error = null) {
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    const end = {utterance: id, error};
    request.settle(end);
    ends.set(id, request.answer);
    if (ends.size > 32) ends.delete(ends.keys().next().value);
    if (!pending.size) publish("");
  }

  function isCurrent(id) {
    return pending.has(id) && state.utterance === id;
  }

  function headId() {
    if (pending.has(state.utterance)) return state.utterance;
    for (const [id, request] of pending) if (!request.began) return id;
  }

  function cancelSpeech({id} = {}) {
    if (id != null && id !== headId()) return;
    if (!pending.size) return;
    for (const [id, request] of pending) finish(id, request.began ? "interrupted" : "canceled");
    voice.cancel();
    if (voice.paused) voice.resume();
  }

  function control(id, action) {
    if (!isCurrent(id)) return false;
    const pause = action === "pause";
    if (!voice.speaking || voice.paused === pause) return false;
    voice[action]();
    return voice.paused === pause;
  }

  function speak({text, lang, rate, queue, voice: uri, audioSession}) {
    if (audioSession != null) {
      throw Object.assign(Error("Omit audioSession outside iOS."), {code: "invalidArgument"});
    }
    if (!voice || !text || !lang) throw Error(unavailable);
    if (rate != null && !(rate >= 0.1 && rate <= 10)) throw Error("Choose a rate from 0.1 to 10");
    const u = new host.SpeechSynthesisUtterance(text);
    u.lang = Intl.getCanonicalLocales(lang)[0];
    if (uri) {
      const selected = voice.getVoices().find(v => v.voiceURI === uri);
      if (!selected) throw Object.assign(Error("Choose an installed voice"), {code: "invalidArgument"});
      u.voice = selected;
    }
    if (rate != null) u.rate = rate;
    const id = String(++serial);
    const splitsPair = i => i < text.length && (text.charCodeAt(i) & 0xfc00) === 0xdc00;
    u.onboundary = ({charIndex: start, charLength: length}) => {
      if (state.paused || !isCurrent(id) || !Number.isInteger(start) || !Number.isInteger(length) ||
          start < 0 || length <= 0 || start + length > text.length ||
          splitsPair(start) || splitsPair(start + length)) return;
      publish(id, start, length);
    };
    u.onstart = () => {
      const request = pending.get(id);
      if (!request || request.began) return;
      request.began = true;
      publish(id);
    };
    const report = paused => {
      if (isCurrent(id))
        publish(id, state.charIndex, state.charLength, paused);
    };
    u.onpause = () => report(true);
    u.onresume = () => report(false);
    u.onend = () => finish(id);
    u.onerror = event => finish(id, event?.error || "synthesis-failed");
    if (!queue) cancelSpeech();
    const request = {began: false};
    request.answer = new Promise(resolve => { request.settle = resolve; });
    pending.set(id, request);
    try {
      voice.speak(u);
    } catch (error) {
      u.onerror();
      throw error;
    }
    return {id};
  }

  function subscribe(group, value, cleanup) {
    let seen, wake;
    const reader = {
      [Symbol.asyncIterator]() { return this; },
      async next() {
        if (group.has(reader) && value() === seen)
          await new Promise(resolve => { wake = resolve; });
        seen = value();
        return {value: value(), done: !group.has(reader)};
      },
      notify() { wake?.(); wake = null; },
      return() {
        group.delete(reader);
        reader.notify();
        if (!group.size) cleanup?.();
        return {done: true};
      },
    };
    group.add(reader);
    return reader;
  }

  return {
    speak,
    enqueueSpeech: args => speak({...args, queue: true}),
    pauseSpeech: ({id}) => control(id, "pause"),
    resumeSpeech: ({id}) => control(id, "resume"),
    speechSynthesisEnd({utterance}) {
      const end = pending.get(utterance)?.answer ?? ends.get(utterance);
      if (!end) throw Error("Pass the ID of one of the last utterances");
      return end;
    },
    cancelSpeech,
    speechSynthesisState() {
      return subscribe(readers, () => state);
    },
    speechSynthesisVoices() {
      if (!voice) throw Error(unavailable);
      if (!listeners.size) {
        refresh();
        voice.addEventListener("voiceschanged", refresh);
      }
      return subscribe(listeners, () => voices, () => {
        voice.removeEventListener("voiceschanged", refresh);
        voices = undefined;
      });
    },
    destroy() {
      for (const reader of readers) reader.return();
      for (const listener of listeners) listener.return();
      cancelSpeech();
    },
  };
}
