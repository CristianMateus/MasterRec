import re

from .models import Candidate

LABELS = {
    "en": ("In this clip", "Clip to review", "Subscribe for more clips.", "What happened here?"),
    "es": ("En este clip", "Clip por revisar", "Suscríbete para más clips.", "¿Qué pasó acá?"),
    "pt": (
        "Neste clipe",
        "Clipe para revisar",
        "Inscreva-se para mais clipes.",
        "O que aconteceu aqui?",
    ),
    "fr": (
        "Dans cet extrait",
        "Extrait à revoir",
        "Abonne-toi pour voir d’autres extraits.",
        "Que s’est-il passé ici ?",
    ),
}

LEADING_FRAGMENT = re.compile(
    r"^(?:y|o|pero|porque|entonces|que|también|por ejemplo|and|or|but|because|then|for example)\b",
    re.IGNORECASE,
)
FILLER = re.compile(r"^(?:ah|eh|em|uh|um|bueno|well|o sea)\b[, ]*", re.IGNORECASE)
TRAVEL_CHARGING = re.compile(r"\b(?:cargadores?|recarga|(?:re)?cargar(?:l[oa]s?)?)\b", re.IGNORECASE)
HYBRID = re.compile(r"\bh[ií]brid[oa]s?\b", re.IGNORECASE)
BRAND = re.compile(r"\bBYD\b", re.IGNORECASE)
AUTONOMY = re.compile(r"\b(?:autonom[ií]a|kil[oó]metros|km)\b", re.IGNORECASE)
HASHTAG = re.compile(r"(?<!\w)#[A-Za-z0-9]{1,24}(?![\w-])")
SETUP = re.compile(
    r"\b(?:[uú]ltim[ao] (?:bala|vida|oportunidad|intento|segundo)|me queda (?:una|uno|solo)|"
    r"si fallo|a que no|no voy a poder|vamos a ver si|qu[eé] pasa si|"
    r"esto va a (?:salir|terminar)|qu[eé] puede salir mal|watch this|what happens if|one (?:shot|life) left|last chance)\b",
    re.I,
)
PAYOFF = re.compile(
    r"\b(?:me salv[eé]|me salv[oó]|sobreviv[ií]|lo logr[eé]|ganamos|gan[eé]|perdimos|"
    r"me mat[oó]|qu[eé] jugada|por poco|casi me muero|la embarr[eé]|qu[eé] desastre|"
    r"me mor[ií]|me mataron|lo mat[eé]|no funcion[oó]|funcion[oó]|sal[ií] vivo|"
    r"nos mataron|se muri[oó]|la cagu[eé]|lo consegu[ií]|we won|i survived|we lost|i made it|i died)\b",
    re.I,
)
MOMENT_TAGS = (
    (r"\b(?:glitch(?:es)?|bugs?)\b", "#Glitch"),
    (r"\b[uú]ltima bala\b", "#UltimaBala"),
    (r"\b(?:la embarr[eé]|fail|qu[eé] desastre)\b", "#Fail"),
    (r"\b(?:me salv[eé]|por poco|casi me muero)\b", "#PorPoco"),
)
TOPIC_TAGS = (
    (r"\b(?:gta|grand theft auto)\s*(?:6|vi|seis|six)\b", "#GTA6"),
    (r"\bBYD\b", "#BYD"),
    (r"\bStarship\b", "#Starship"),
    (r"\b(?:gta|gameplay|videojuegos?|npc|streaming)\b", "#Gaming"),
    (r"\b(?:h[ií]bridos?|4\s*[x×]\s*4|autos?|carros?)\b", "#Autos"),
)


def merge_hashtags(*groups: list[str]) -> list[str]:
    unique = {}
    for group in groups:
        for tag in group:
            unique.setdefault(tag.casefold(), tag)
    return list(unique.values())[:3]


def suggested_hashtags(text: str, potaje: bool, recording: str = "") -> list[str]:
    topic = next(
        (
            tag
            for source in (text, re.sub(r"[_-]", " ", recording))
            for pattern, tag in TOPIC_TAGS
            if re.search(pattern, source, re.IGNORECASE)
        ),
        None,
    )
    moment = next((tag for pattern, tag in MOMENT_TAGS if re.search(pattern, text, re.I)), None)
    return [
        *([topic] if topic else []),
        *([moment] if moment else []),
        *(["#PotajeCarcelario"] if potaje else []),
        "#Shorts",
    ][:3]


def append_hashtags(text: str, tags: list[str], limit: int) -> str:
    wanted = {tag.casefold() for tag in tags}
    text = " ".join(
        HASHTAG.sub(
            lambda match: "" if match[0].casefold() in wanted else match[0],
            text,
        ).split()
    )
    suffix = " ".join(tags)
    budget = limit - len(suffix) - 1
    if len(text) > budget:
        shortened = text[:budget]
        if text[budget : budget + 1] != " " and " " in shortened:
            shortened = shortened.rsplit(" ", 1)[0]
        text = shortened.rstrip()
    return f"{text} {suffix}".strip()


def spanish_topic(text: str) -> tuple[str, str] | None:
    charging = TRAVEL_CHARGING.search(text)
    trip = re.search(
        r"(?i:\b(?:ir|viaje|viajar|ruta)\s+(?:a|hasta|hacia)\s+)([A-ZÁÉÍÓÚÑ][\wáéíóúñ-]+)",
        text,
    )
    if trip and charging:
        destination = trip[1]
        return (
            f"¿Cómo planeas un viaje a {destination[:35]} si necesitas recargar?",
            f"El viaje a {destination[:35]} sirve de ejemplo para hablar de dónde recargar y cómo planear la ruta.",
        )
    if HYBRID.search(text) and BRAND.search(text):
        if charging:
            return (
                (
                    "Híbridos de BYD: ¿qué pasa si se te olvida cargar?",
                    "Una mirada a los híbridos de BYD y a la pregunta de cómo cambia la rutina de carga.",
                )
                if re.search(r"olvid\w*.{0,32}\b(?:re)?cargar(?:l[oa]s?)?\b", text, re.IGNORECASE)
                else (
                    "Híbridos de BYD: ¿qué cambia a la hora de cargar?",
                    "El clip habla de los híbridos de BYD y de la carga en el uso cotidiano.",
                )
            )
        return ("¿Qué ofrece BYD en híbridos?", "El clip pone el foco en los híbridos de BYD.")
    if re.search(r"\bStarship\b", text, re.IGNORECASE) and re.search(
        r"\bingenier\w+", text, re.IGNORECASE
    ):
        return (
            "Starship vista desde la ingeniería",
            "Un comentario sobre Starship y el trabajo de sus ingenieros.",
        )
    if AUTONOMY.search(text) and re.search(r"\b4\s*[x×]\s*4\b", text, re.IGNORECASE):
        return (
            "Un 4x4 y la pregunta por su autonomía",
            "El clip comenta el 4x4 y el alcance que se menciona en kilómetros.",
        )
    return None


def posting_copy(text: str, start: float, language: str) -> tuple[str, str]:
    _, review, subscribe, _ = LABELS.get(language, LABELS["en"])
    clean = " ".join(re.sub(r"[\x00-\x1f\x7f-\x9f]", " ", text).split())
    if language == "es" and (SETUP.search(clean) or PAYOFF.search(clean)):
        # Keep the speaker's wording, including negations and the actual outcome.
        phrases = [
            line.strip()
            for line in re.split(r"(?<=[.!?…])\s+", clean)
            if 7 <= len(line.strip()) <= 120 and not LEADING_FRAGMENT.match(line.strip())
        ]
        hooks = [
            line for line in phrases if len(line) <= 58 and (SETUP.search(line) or PAYOFF.search(line))
        ]
        if hooks:
            hook = max(hooks, key=lambda line: (bool(PAYOFF.search(line)), bool(SETUP.search(line))))
            context = next((line for line in phrases if line != hook and SETUP.search(line)), None)
            return hook.rstrip("."), context or hook
    topic = spanish_topic(clean) if language == "es" else None
    if topic:
        title, summary = topic
        return title, f"{summary} {subscribe}"

    lines = []
    for sentence in re.findall(r"[^.!?…]+[.!?](?=\s|$)", clean):
        sentence = FILLER.sub("", sentence.strip()).lstrip(" ,¿¡")
        if (
            len(sentence.split()) >= 5
            and 24 <= len(sentence) <= 180
            and not LEADING_FRAGMENT.match(sentence)
            and not re.match(
                r"^(?:quiero|wait|espera|esto|eso|este|ese|esa|muchachos)\b", sentence, re.IGNORECASE
            )
        ):
            if sentence.endswith("?") and language == "es":
                sentence = "¿" + sentence
            lines.append(sentence[0].upper() + sentence[1:])
    title_line = next((line for line in lines if len(line) <= 95), None)
    if title_line:
        second = next(
            (
                line
                for line in lines
                if line != title_line and len(title_line) + len(line) + len(subscribe) + 2 <= 300
            ),
            None,
        )
        summary = f"{title_line} {second}" if second else title_line
        return title_line.rstrip("."), f"{summary} {subscribe}"
    timestamp = f"{int(start) // 60}:{int(start) % 60:02d}"
    return f"{review} · {timestamp}", subscribe


def refresh_copy(clip: Candidate, language: str) -> Candidate:
    intro, _, _, old_hook = LABELS.get(language, LABELS["en"])
    old_title = clip.title.startswith("«") and clip.title.endswith(f"»… {old_hook}")
    old_description = clip.description.startswith(f"{intro} · «")
    if not (old_title or old_description or not clip.description):
        return clip
    title, description = posting_copy(clip.text, clip.start, language)
    return clip.model_copy(
        update={
            "title": title if old_title else clip.title,
            "description": description if old_description or not clip.description else clip.description,
        }
    )
