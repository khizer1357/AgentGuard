import json


def evaluate_llm_response(
    response_text,
    required_fields,
    expected_values=None
):
    steps = []

    def reject_constant(value):
        raise ValueError("Invalid JSON constant")

    try:
        data = json.loads(
            response_text,
            parse_constant=reject_constant
        )

        if not isinstance(data, dict):
            raise ValueError("Expected a JSON object")

    except ValueError:
        return {
            "passed": False,
            "steps": [
                {
                    "action": "json_format",
                    "passed": False,
                    "error": "Response is not a valid JSON object"
                }
            ]
        }

    steps.append({
        "action": "json_format",
        "passed": True
    })

    type_map = {
        "string": (str,),
        "integer": (int,),
        "number": (int, float),
        "boolean": (bool,),
        "object": (dict,),
        "array": (list,),
        "null": (type(None),)
    }

    for field, expected_type in required_fields.items():

        passed = (
            field in data
            and type(data[field]) in type_map[expected_type]
        )

        steps.append({
            "action": f"field_type:{field}",
            "passed": passed,
            "error": None if passed else
                f"Missing field or incorrect type: {expected_type}"
        })

    for field, expected_value in (expected_values or {}).items():

        passed = (
            field in data
            and type(data[field]) is type(expected_value)
            and data[field] == expected_value
        )

        steps.append({
            "action": f"expected_value:{field}",
            "passed": passed,
            "error": None if passed else
                "Value does not match expected result"
        })

    return {
        "passed": all(step["passed"] for step in steps),
        "steps": steps
    }