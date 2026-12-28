import pytest
from agentguard.llm_runner import evaluate_llm_response


def test_valid_response():
    result = evaluate_llm_response(
        '{"category": "billing", "priority": "high"}',
        {"category": "string", "priority": "string"},
        {"category": "billing"}
    )

    assert result["passed"] is True


@pytest.mark.parametrize("response_text", [
    "This is not JSON",
    '{"category":',
    '["billing", "technical"]',
    '{"score": NaN}'
])
def test_invalid_json(response_text):

    result = evaluate_llm_response(
        response_text,
        {"category": "string"}
    )

    assert result["passed"] is False


def test_missing_field():
    result = evaluate_llm_response(
        '{"category": "billing"}',
        {"category": "string", "priority": "string"}
    )

    assert result["passed"] is False


def test_wrong_data_type():
    result = evaluate_llm_response(
        '{"priority": 123}',
        {"priority": "string"}
    )

    assert result["passed"] is False


def test_boolean_is_not_integer():
    result = evaluate_llm_response(
        '{"score": true}',
        {"score": "integer"}
    )

    assert result["passed"] is False


def test_incorrect_expected_value():
    result = evaluate_llm_response(
        '{"category": "technical"}',
        {"category": "string"},
        {"category": "billing"}
    )

    assert result["passed"] is False