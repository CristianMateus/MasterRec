import base64
import io
import json
import sys
import wave


def main():
    _, dependencies, model = sys.argv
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
    for line in sys.stdin.buffer:
        try:
            request = json.loads(line)
            settings = SynthesisConfig(length_scale=config.length_scale / request["rate"])
            wav = io.BytesIO()
            with wave.open(wav, "wb") as output:
                voice.synthesize_wav(request["text"], output, syn_config=settings)
            sys.stdout.buffer.write(base64.b64encode(wav.getvalue()))
        except Exception:
            pass
        sys.stdout.buffer.write(b"\n")
        sys.stdout.buffer.flush()


if __name__ == "__main__":
    main()
