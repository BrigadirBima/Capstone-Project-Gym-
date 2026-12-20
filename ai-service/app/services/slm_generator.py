"""Backward-compatible alias re-exporting SLMMessageGenerator from message_generator."""

from app.services.message_generator import (
    FEW_SHOT_MESSAGES,
    SYSTEM_PROMPT,
    SLMMessageGenerator,
    _build_user_prompt,
    _clean_generated_text,
)

__all__ = [
    "FEW_SHOT_MESSAGES",
    "SYSTEM_PROMPT",
    "SLMMessageGenerator",
    "_build_user_prompt",
    "_clean_generated_text",
]
