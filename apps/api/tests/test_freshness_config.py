import pytest
from pydantic import ValidationError

from safarnama_api.domain.vocabulary import DataType
from safarnama_api.freshness_config import FreshnessConfig, load_freshness_config


def test_repository_config_lists_all_types_and_all_are_unset() -> None:
    config = load_freshness_config()
    assert set(config.policies) == set(DataType)
    assert not any(policy.is_set for policy in config.policies.values())


def _config(**policy: object) -> dict[str, object]:
    policies: dict[str, object] = {t.value: {} for t in DataType}
    policies["seasonal_access"] = policy
    return {"version": 1, "policies": policies}


def test_policy_can_be_set_explicitly() -> None:
    config = FreshnessConfig.model_validate(_config(review_after_days=30, stale_after_days=60))
    assert config.policies[DataType.SEASONAL_ACCESS].is_set


@pytest.mark.parametrize(
    "policy",
    [
        {"review_after_days": 30},
        {"review_after_days": 90, "stale_after_days": 30},
        {"review_after_days": 0, "stale_after_days": 10},
        {"review_days": 10},
    ],
)
def test_invalid_policies_rejected(policy: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        FreshnessConfig.model_validate(_config(**policy))


def test_missing_data_type_rejected() -> None:
    with pytest.raises(ValidationError, match="missing policies"):
        FreshnessConfig.model_validate({"version": 1, "policies": {"destination_profile": {}}})
