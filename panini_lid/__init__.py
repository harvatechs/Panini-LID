# panini_lid/__init__.py
"""Panini-LID by Asimov Super Intelligence: 99-language spoken language identification."""

from panini_lid.config import (
    RELIABILITY_MARGIN,
    UNRELIABLE_LANGUAGES,
    PaniniConfig,
    load_languages,
    load_meta,
)
from panini_lid.inference import (
    IdentificationResult,
    LanguagePrediction,
    PaniniLID,
    load_model,
)
from panini_lid.model import PaniniLIDModel

__version__ = "1.0.0"

__all__ = [
    "IdentificationResult",
    "LanguagePrediction",
    "PaniniConfig",
    "PaniniLID",
    "PaniniLIDModel",
    "RELIABILITY_MARGIN",
    "UNRELIABLE_LANGUAGES",
    "__version__",
    "load_languages",
    "load_meta",
    "load_model",
]
