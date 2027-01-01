export function implementation(context, host = globalThis) {
  const voice = host.speechSynthesis;
  let serial = 0;
  let current = null;

  function finish(reading, error = null) {
    if (reading.over) return;
    reading.over = true;
    reading.settle({utterance: reading.id, error});
  }

  function cancelSpeech() {
    if (!current || current.over) return;
    finish(current, "interrupted");
    voice.cancel();
    if (voice.paused) voice.resume();
  }

  return {
    speak({text, lang, voice: uri}) {
      cancelSpeech();
      const selected = voice?.getVoices().find(v => v.voiceURI === uri);
      if (!selected) throw Object.assign(Error("Choose an installed voice"), {code: "invalidArgument"});
      const words = new host.SpeechSynthesisUtterance(text);
      words.voice = selected;
      words.lang = lang;
      const reading = {id: String(++serial), over: false};
      reading.end = new Promise(resolve => { reading.settle = resolve; });
      words.onend = () => finish(reading);
      words.onerror = event => finish(reading, event.error || "synthesis-failed");
      voice.speak(words);
      current = reading;
      return {id: reading.id};
    },
    speechSynthesisEnd({utterance}) {
      return current?.id === utterance ? current.end : {utterance, error: "interrupted"};
    },
    cancelSpeech,
    async *speechSynthesisVoices({signal}) {
      if (!voice) throw Error("This browser has no voices");
      while (!signal.aborted) {
        // Listen before the list is read, so that no change is missed.
        const changed = new Promise(resolve => {
          voice.addEventListener("voiceschanged", resolve, {once: true, signal});
          signal.addEventListener("abort", resolve, {once: true});
        });
        yield voice.getVoices().map(v => ({voiceURI: v.voiceURI, lang: v.lang, localService: v.localService}));
        await changed;
      }
    },
    destroy: cancelSpeech,
  };
}
