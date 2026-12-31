import base64
import ctypes
import io
import json
import re
import sys
import wave
from pathlib import Path


PRONUNCIATION = {
    "hi": "jai", "hey": "jéi", "hello": "jelóu", "host": "jóst", "hosts": "jósts",
    "stream": "estrím", "streaming": "estríming", "streamer": "estrímer",
    "live": "láiv", "raid": "réid", "follow": "fólow", "like": "láik",
    "youtube": "yutúb", "twitch": "tuích", "kick": "kik", "play": "pléi",
    "game": "guéim", "gaming": "guéiming", "gg": "yi yi", "ok": "oquéi",
}


def speech_input(text, rate, classic=False):
    # Only change whole words for speech. Never rewrite chat or match inside handles.
    text = re.sub(r"[\x00-\x1f]", " ", text).strip()
    text = re.sub(r"@\w+(?:[.-]\w+)*|\w+", lambda m: PRONUNCIATION.get(m[0].casefold(), m[0]), text)
    words = re.findall(r"\w+", text)
    if len(words) == 1 and len(words[0]) <= 5:
        if text[-1] not in ".!?":
            text += "."
        rate *= 0.82 if classic else 0.65
    return text, rate


def classic_voice(dependencies, feminine=False):
    # This worker owns eSpeak's process-global state. Piper runs in a different worker.
    root = Path(dependencies) / "piper_tts"
    lib = ctypes.CDLL(str(root / "espeakbridge.pyd"))
    # AUDIO_OUTPUT_SYNCHRONOUS delivers PCM to our callback, never to the speakers.
    lib.espeak_Initialize.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_char_p, ctypes.c_int]
    sample_rate = lib.espeak_Initialize(2, 0, str(root / "espeak-ng-data").encode(), 0)
    variant = b"es-419+f3" if feminine else b"es-419+m3"
    if sample_rate <= 0 or lib.espeak_SetVoiceByName(variant) != 0:
        raise RuntimeError("No se pudo abrir la voz clásica")
    callback = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p)
    buffer = bytearray()

    @callback
    def collect(samples, count, _events):
        if samples and count > 0:
            if len(buffer) + count * 2 > 4_000_000:
                return 1
            buffer.extend(ctypes.string_at(samples, count * 2))
        return 0

    lib.espeak_SetSynthCallback.argtypes = [callback]
    lib.espeak_SetSynthCallback.restype = None
    lib.espeak_SetSynthCallback(collect)
    lib.espeak_Synth.argtypes = [ctypes.c_char_p, ctypes.c_size_t, ctypes.c_uint, ctypes.c_int,
                                ctypes.c_uint, ctypes.c_uint, ctypes.c_void_p, ctypes.c_void_p]
    # Pitch, intonation range and word gap (in units of 10 ms).
    for parameter, value in [(3, 41), (4, 30), (7, 3)]:
        lib.espeak_SetParameter(parameter, value, 0)

    def render(text, rate, output):
        buffer.clear()
        lib.espeak_SetParameter(1, max(90, round(153 * rate)), 0)
        data = text.encode("utf-8")
        # UTF-8 plain text only. No SSML or phoneme instructions from chat.
        if lib.espeak_Synth(data, len(data) + 1, 0, 1, 0, 1, None, None) != 0 or not buffer:
            raise RuntimeError("No se pudo generar la voz clásica")
        output.setparams((1, 2, sample_rate, 0, "NONE", ""))
        output.writeframes(buffer)

    # Keep the native callback alive as long as the worker can synthesize speech.
    render.collect = collect
    return render


def ald_voice(dependencies, model):
    sys.path.insert(0, dependencies)
    import onnxruntime
    from piper_tts import PiperVoice, SynthesisConfig
    from piper_tts.config import PiperConfig

    with open(model + ".json", encoding="utf-8") as config_file:
        config = PiperConfig.from_dict(json.load(config_file))
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 1
    options.inter_op_num_threads = 1
    session = onnxruntime.InferenceSession(model, sess_options=options, providers=["CPUExecutionProvider"])
    voice = PiperVoice(session=session, config=config)

    def render(text, rate, output):
        settings = SynthesisConfig(length_scale=config.length_scale / rate)
        voice.synthesize_wav(text, output, syn_config=settings)
    return render


def main():
    dependencies, model = sys.argv[1:3]
    style = sys.argv[3] if len(sys.argv) > 3 else "ald"
    classic = style in ("classic", "clara")
    render = classic_voice(dependencies, style == "clara") if classic else ald_voice(dependencies, model)
    for line in sys.stdin.buffer:
        try:
            request = json.loads(line)
            text, rate = speech_input(request["text"], request["rate"], classic)
            wav = io.BytesIO()
            with wave.open(wav, "wb") as output:
                render(text, rate, output)
            sys.stdout.buffer.write(base64.b64encode(wav.getvalue()))
        except Exception:
            pass
        sys.stdout.buffer.write(b"\n")
        sys.stdout.buffer.flush()


if __name__ == "__main__":
    main()
