"""Freshness policy configuration, per data type.

Policies are deliberately unset until the owner agrees verification rules. An unset policy
means records of that type are "not assessed"; no default periods exist in code.
"""

from pathlib import Path
from typing import Annotated, Self

import yaml
from pydantic import BaseModel, ConfigDict, Field, model_validator

from safarnama_api.domain.vocabulary import DataType

DEFAULT_PATH = Path(__file__).resolve().parents[4] / "config" / "freshness_policies.yaml"

Days = Annotated[int, Field(gt=0)]


class FreshnessPolicy(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    review_after_days: Days | None = None
    stale_after_days: Days | None = None

    @property
    def is_set(self) -> bool:
        return self.review_after_days is not None and self.stale_after_days is not None

    @model_validator(mode="after")
    def _consistent(self) -> Self:
        if (self.review_after_days is None) != (self.stale_after_days is None):
            raise ValueError("set both review_after_days and stale_after_days, or neither")
        if (
            self.review_after_days is not None
            and self.stale_after_days is not None
            and self.review_after_days > self.stale_after_days
        ):
            raise ValueError("review_after_days must be <= stale_after_days")
        return self


class FreshnessConfig(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    version: int = Field(ge=1, le=1)
    policies: dict[DataType, FreshnessPolicy]

    @model_validator(mode="after")
    def _all_types_listed(self) -> Self:
        missing = set(DataType) - set(self.policies)
        if missing:
            raise ValueError(f"missing policies for: {', '.join(sorted(missing))}")
        return self


def load_freshness_config(path: Path = DEFAULT_PATH) -> FreshnessConfig:
    return FreshnessConfig.model_validate(yaml.safe_load(path.read_text()))
