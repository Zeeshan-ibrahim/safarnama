"""Application settings, read from environment variables prefixed with SAFARNAMA_."""

from datetime import date
from functools import lru_cache
from typing import Annotated, Literal

from pydantic import Field, HttpUrl, PostgresDsn, SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SAFARNAMA_", extra="ignore")

    environment: Literal["local", "test", "ci"] = "local"
    # Optional so the app (and its liveness check) can start without a database.
    # Kept as SecretStr so the password never appears in logs or reprs.
    database_url: SecretStr | None = None
    database_connect_timeout_seconds: int = Field(default=3, ge=1, le=30)
    # Fictional fixture records are hidden from the API unless this is switched on.
    include_synthetic_data: bool = False
    # The internal review pages. They have no sign-in, so only switch them on locally.
    review_enabled: bool = False
    # Local routing engine. Unset means every leg is reported as unavailable.
    routing_url: HttpUrl | None = None
    routing_timeout_seconds: float = Field(default=5, gt=0, le=60)
    # A route that starts or ends further than this from the requested point is rejected.
    routing_max_road_gap_meters: int = Field(default=1000, ge=0, le=35_000)
    # Date of the OpenStreetMap data the engine was built from.
    routing_map_date: date | None = None
    # Comma-separated in the environment, e.g. "http://localhost:3000,http://127.0.0.1:3000".
    cors_origins: Annotated[list[str], NoDecode] = Field(default_factory=list)

    @field_validator("database_url")
    @classmethod
    def _validate_dsn(cls, value: SecretStr | None) -> SecretStr | None:
        if value is not None:
            PostgresDsn(value.get_secret_value())
        return value

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
