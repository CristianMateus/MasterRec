from typing import Annotated, Literal
from uuid import uuid4

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, StringConstraints, model_validator

ID = Annotated[str, StringConstraints(pattern=r"^[a-f0-9]{32}$")]
Short = Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Level = Annotated[int, Field(ge=0, le=100, strict=True)]
Seconds = Annotated[FiniteFloat, Field(ge=0)]
WhisperSize = Literal["base", "small"]
Hotwords = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=240, pattern=r"^[^\p{Cc}]*$")
]
PostTitle = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100, pattern=r"^[^\p{Cc}]+$")
]
PostDescription = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300, pattern=r"^[^\p{Cc}]+$")
]


class Data(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CaptionStyle(Data):
    color: Literal["white", "yellow"] = "white"
    size: Annotated[int, Field(ge=36, le=78)] = 58


class EditorialWeights(Data):
    sarcasm: Level = 50
    dry_humor: Level = 50
    absurdity: Level = 50
    dark_humor: Level = 30
    reactions: Level = 65
    memes: Level = 50
    commentary: Level = 55


class Profile(Data):
    name: Name
    description: str = Field(default="", max_length=1000)
    language: Literal["auto", "es", "en", "pt", "fr"] = "auto"
    dialect: Short = ""
    hotwords: Hotwords = ""
    audience: Short = ""
    categories: list[Short] = Field(default_factory=list, max_length=16)
    humor: Short = ""
    instructions: str = Field(default="", max_length=1800)
    exclusions: list[Short] = Field(default_factory=list, max_length=16)
    weights: EditorialWeights = Field(default_factory=EditorialWeights)
    duration: int = Field(default=30, ge=15, le=60)
    captions: CaptionStyle = Field(default_factory=CaptionStyle)
    branding: Short = ""


POTAJE = "00000000000000000000000000000001"
GENERIC = "00000000000000000000000000000002"
PRESETS = {
    POTAJE: Profile(
        name="Potaje Carcelario",
        language="es",
        dialect="Colombian Spanish",
        description="Deadpan Colombian commentary, unexpected comparisons and spontaneous reactions.",
        audience="Spanish-speaking Colombian and Latin American gamers and internet culture fans, ages 18–35",
        categories=[
            "Gaming",
            "Livestreams",
            "Reactions",
            "Internet absurdities",
            "Current events",
            "Political satire",
            "Food reviews",
            "Memes",
        ],
        humor="Dry, sarcastic, absurd, self-deprecating, dark and naturally profane",
        instructions=(
            "Favor quiet sarcasm and complete observations with a hook in three seconds and a payoff. "
            "Keep context and Colombian slang. Look for funny commentary about NPCs, glitches, chaotic "
            "gameplay, viewer interactions and comparisons to Colombia when supported by the words. "
            "Keep the masked host's existing composition. Avoid forced prison jokes."
        ),
        exclusions=[
            "generic gameplay",
            "personal harassment",
            "discriminatory humor",
            "invented dialogue",
            "unverified allegations treated as facts",
            "misleading titles",
        ],
        weights=EditorialWeights(
            sarcasm=85, dry_humor=95, absurdity=90, dark_humor=65, reactions=40, memes=85, commentary=80
        ),
        captions=CaptionStyle(color="yellow"),
    ),
    GENERIC: Profile(
        name="Generic Creator", description="A balanced starting point for stories and lively reactions."
    ),
}


class AudioTrack(Data):
    index: int
    codec: str
    label: str = ""


class Media(Data):
    duration: Seconds
    size: int
    width: int
    height: int
    rotation: int
    aspect: float
    fps: float
    codec: str
    audio: list[AudioTrack]


class Segment(Data):
    start: Seconds
    end: Seconds
    text: str = Field(max_length=2000)

    @model_validator(mode="after")
    def ordered(self):
        if self.end <= self.start:
            raise ValueError("Segment end must follow its start")
        return self


class ClipRange(Data):
    start: Annotated[FiniteFloat, Field(ge=0, strict=True)]
    end: Annotated[FiniteFloat, Field(gt=0, strict=True)]

    @model_validator(mode="after")
    def valid_duration(self):
        if not 0.25 <= self.end - self.start <= 180:
            raise ValueError("Clips must last between 0.25 and 180 seconds.")
        return self


class Trim(ClipRange):
    id: int = Field(strict=True, ge=0)


class Candidate(Segment):
    original: ClipRange | None = None
    id: int = Field(ge=0)
    title: str = Field(max_length=120)
    description: str = Field(default="", max_length=300)
    reason: str = Field(max_length=320)
    score: Annotated[FiniteFloat, Field(ge=0, le=100)]
    manual: bool = False
    hashtags: list[Annotated[str, StringConstraints(pattern=r"^#[A-Za-z0-9]{1,24}$")]] = Field(
        default_factory=list, max_length=3
    )


class Moment(Data):
    position: Annotated[FiniteFloat, Field(ge=0, strict=True)]


class Review(Data):
    id: int = Field(ge=0)
    title: Name
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=220)]
    score: Level


class Reviews(Data):
    clips: list[Review] = Field(min_length=1, max_length=12)


class Analysis(Data):
    visual: bool = Field(default=False, strict=True)
    game: Annotated[
        str,
        StringConstraints(strict=True, strip_whitespace=True, max_length=80, pattern=r"^[^\p{Cc}]*$"),
    ] = ""
    focus: Literal["auto", "gameplay", "reactions", "stories"] = "auto"
    cues: Annotated[
        str,
        StringConstraints(strict=True, strip_whitespace=True, max_length=120, pattern=r"^[^\p{Cc}]*$"),
    ] = ""
    profile_id: ID = POTAJE
    track: int | None = Field(default=None, ge=0)
    count: int = Field(default=5, ge=1, le=12)
    duration: int | None = Field(default=None, ge=15, le=60)
    semantic: bool = False
    audio_only: bool = False
    whisper_model: WhisperSize = "base"


class ClipCopy(Data):
    id: int = Field(ge=0, strict=True)
    exact: bool = Field(default=False, strict=True)
    title: PostTitle
    description: PostDescription


OverlayText = Annotated[
    str, StringConstraints(strict=True, strip_whitespace=True, max_length=72, pattern=r"^[^\p{Cc}]*$")
]


class Overlay(Data):
    id: int = Field(ge=0, strict=True)
    top: OverlayText = ""
    bottom: OverlayText = ""


class ClipLabels(Data):
    id: int = Field(strict=True, ge=0)
    enabled: bool | None = Field(default=None, strict=True)
    top: OverlayText | None = None
    bottom: OverlayText | None = None


class TikTokDraft(Data):
    enabled: bool = Field(strict=True)
    title: Annotated[str, StringConstraints(strict=True, max_length=60, pattern=r"^[^\p{Cc}]*$")]
    numbered: bool = Field(strict=True)
    first: int = Field(strict=True, ge=1, le=999999)
    edits: list[ClipLabels] = Field(max_length=24)
    posting: list[ClipCopy] = Field(max_length=24)


class Export(Data):
    overlays: list[Overlay] = Field(default_factory=list, max_length=12)
    clips: list[Annotated[int, Field(ge=0)]] = Field(min_length=1, max_length=12)
    fps: Literal[30, 60] = 30
    subtitles: Literal["sidecar", "burn", "social", "off"] = "sidecar"
    posting: list[ClipCopy] = Field(default_factory=list, max_length=12)


def new_id() -> str:
    return uuid4().hex
